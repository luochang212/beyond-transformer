import json
import sys
import traceback
from functools import lru_cache

import torch
from tokenizers import Tokenizer
from transformers import MambaForCausalLM

torch.set_num_threads(4)
tokenizer = Tokenizer.from_file(".model/tokenizer.json")
model = MambaForCausalLM.from_pretrained(".model", local_files_only=True).eval()
net = model.backbone


def scan(block, residual):
    m = block.mixer
    length = residual.shape[1]
    norm = block.norm(residual)
    x, z = m.in_proj(norm).transpose(1, 2).chunk(2, dim=1)
    conv = m.conv1d(x)[..., :length]
    u = torch.nn.functional.silu(conv)
    low, B, C = m.x_proj(u.transpose(1, 2)).split([48, 16, 16], -1)
    dt = torch.nn.functional.softplus(m.dt_proj(low)).transpose(1, 2)
    A = -torch.exp(m.A_log.float())
    decay = torch.exp(A[None, :, None, :] * dt[..., None])
    write = dt[..., None] * B[:, None, :, :] * u[..., None]
    h = torch.zeros(1, 1536, 16)
    states, reads = [], []
    for t in range(length):
        h = decay[:, :, t] * h + write[:, :, t]
        states.append(h)
        reads.append((h @ C[:, t, :, None]).squeeze(-1))
    read = torch.stack(reads, dim=2)
    skip = u * m.D[None, :, None]
    gated = (read + skip) * torch.nn.functional.silu(z)
    update = m.out_proj(gated.transpose(1, 2))
    output = residual + update
    return dict(norm=norm, x=x, z=z, conv=conv, u=u, B=B, C=C, dt=dt, A=A,
                decay=decay, write=write, states=torch.stack(states, dim=2),
                read=read, skip=skip, gated=gated, update=update, output=output)


def rms(x):
    return x.square().mean(-1).sqrt()


@lru_cache(maxsize=1)
def forward(text):
    enc = tokenizer.encode(text, add_special_tokens=False)
    if not 1 <= len(enc.ids) <= 64:
        raise ValueError(f"当前为 {len(enc.ids)} 个 Token，请将输入控制在 1–64 个 Token。")
    ids = torch.tensor([enc.ids])
    result = model(ids, use_cache=False, output_hidden_states=True)
    residuals = (net.embeddings(ids), *result.hidden_states[:-1])
    probs, indices = result.logits[0].softmax(-1).topk(3)
    tokens = []
    for i, token_id in enumerate(enc.ids):
        start, end = enc.offsets[i]
        tokens.append(dict(id=token_id, piece=enc.tokens[i], span=text[start:end],
                           predictions=[[tokenizer.decode([k], skip_special_tokens=False)
                                         or str(k), prob] for k, prob in
                                        zip(indices[i].tolist(), probs[i].tolist())]))
    return residuals, dict(tokens=tokens, grid=[rms(x[0]).tolist() for x in residuals[1:]])


@lru_cache(maxsize=1)
def replay(text, layer):
    residuals, _ = forward(text)
    values = scan(net.layers[layer], residuals[layer])
    reference = residuals[layer + 1]
    torch.testing.assert_close(values["output"], reference, atol=1e-5, rtol=1e-5)
    values["residual"] = residuals[layer]
    return values, (values["output"] - reference).abs().max().item()


@torch.inference_mode()
def inspect(text, layer, channel, feature):
    if not isinstance(text, str) or not text.strip() or len(text) > 2048:
        raise ValueError("请输入一段非空短文本。")
    for i, limit in zip((layer, channel, feature), (24, 1536, 768)):
        if type(i) is not int or not 0 <= i < limit:
            raise ValueError("层或通道索引超出范围。")
    _, summary = forward(text)
    data, error = replay(text, layer)
    detail = {k: data[k][0, channel].tolist() for k in
              ("x", "z", "conv", "u", "dt", "decay", "write", "states", "read", "skip", "gated")}
    for key in ("residual", "norm", "update", "output"):
        detail[key] = data[key][0, :, feature].tolist()
    for key in ("B", "C"):
        detail[key] = data[key][0].tolist()
    mixer = net.layers[layer].mixer
    return dict(**summary, **detail, error=error, A=data["A"][channel].tolist(),
                D=mixer.D[channel].item(), kernel=mixer.conv1d.weight[channel, 0].tolist(),
                bias=mixer.conv1d.bias[channel].item(),
                stateRms=rms(data["states"][0].transpose(0, 1)).tolist())


if __name__ == "__main__":
    for line in sys.stdin:
        try:
            print(json.dumps(inspect(**json.loads(line)), allow_nan=False), flush=True)
        except ValueError as exc:
            print(json.dumps(dict(errorMessage=str(exc))), flush=True)
        except Exception:
            traceback.print_exc()
            print(json.dumps(dict(errorMessage="推理失败，请查看本机服务日志。")), flush=True)
