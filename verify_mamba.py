import torch
from mamba import inspect, forward, replay, net, tokenizer


def close(a, b):
    torch.testing.assert_close(torch.as_tensor(a), torch.as_tensor(b), atol=1e-5, rtol=1e-5)


@torch.inference_mode()
def verify():
    text = "The capital of France is Paris. 北京"
    residuals, summary = forward(text)
    assert len(residuals) == 25
    assert len(summary["tokens"]) == len(tokenizer.encode(text).ids)
    errors = []
    for layer in range(24):
        data, error = replay(text, layer)
        errors.append(error)
        h = data["states"]
        close(h[:, :, 0], data["write"][:, :, 0])
        close(h[:, :, 1:], data["decay"][:, :, 1:] * h[:, :, :-1] + data["write"][:, :, 1:])
        close(data["output"], residuals[layer + 1])
        close(data["gated"], (data["read"] + data["skip"]) * torch.nn.functional.silu(data["z"]))
    ids = torch.tensor([tokenizer.encode(text).ids])
    reference = net(ids, use_cache=True)
    for layer in (0, 11, 23):
        data, _ = replay(text, layer)
        close(data["states"][:, :, -1], reference.cache_params.ssm_states[layer])
    result = inspect(text, 23, 1535, 767)
    close(result["output"], residuals[-1][0, :, -1])
    close(result["states"], data["states"][0, -1])
    assert len(inspect("a", 0, 0, 0)["states"]) == 1
    assert len(inspect(" a"*64, 0, 0, 0)["states"]) == 64
    for bad in ("", " a"*65):
        try:
            inspect(bad, 0, 0, 0)
        except ValueError:
            continue
        raise AssertionError(bad)
    print("24 layers, max absolute output error", max(errors))


verify()
