import json
from pathlib import Path
import torch
from torch import nn
from torch.nn import functional as F

ROOT = Path(__file__).resolve().parents[1]
torch.set_num_threads(1)
torch.set_default_dtype(torch.float64)
NAMES = ("rwkv7", "mlstm", "gdn", "kda")


class Memory(nn.Module):
    def __init__(self, kind):
        super().__init__()
        self.kind = kind
        self.key = nn.Parameter(torch.randn(3, 4))
        self.query = nn.Parameter(torch.randn(3, 4))
        self.gates = nn.Parameter(torch.randn(3, 10) * .25)
        self.removal = nn.Parameter(torch.ones(4))
        self.boost = nn.Parameter(torch.zeros(4))

    def coefficients(self):
        k, g = self.key, self.gates
        beta = g[:, 4:5].sigmoid()
        if self.kind == "mlstm":
            return dict(key=k/2, query=self.query, decay=g[:, :1].sigmoid(),
                        write=g[:, 4:5].exp(), output=g[:, 5:7].sigmoid())
        if self.kind == "rwkv7":
            d = (-0.6065306597126334 * g[:, :4].sigmoid()).exp()
            a = g[:, 4:8].sigmoid()
            return dict(key=k * (1 + (a-1)*self.boost), query=self.query, decay=d,
                        remove=F.normalize(k*self.removal), rate=a)
        alpha = g[:, :4 if self.kind == "kda" else 1].sigmoid()
        return dict(key=F.normalize(k), query=F.normalize(self.query), decay=alpha, write=beta)

    def forward(self, ids, vals):
        coeff = self.coefficients()
        batch = ids.size(0)
        state = torch.zeros(batch, 2, 4)
        n = torch.zeros(batch, 4)
        eye = torch.eye(4)
        outputs, states, normals = [], [], []
        for idx, value in zip(ids.T, vals.transpose(0, 1)):
            c = {name: p[idx] for name,p in coeff.items()}
            key = c["key"]
            update = value.unsqueeze(-1) * key.unsqueeze(1)
            d = torch.diag_embed(c["decay"].expand(-1,4))
            if self.kind == "rwkv7":
                u = c["remove"]
                trans = d - u.unsqueeze(2) * (u*c["rate"]).unsqueeze(1)
                state = state @ trans + update
            elif self.kind == "mlstm":
                state = state @ d + c["write"].unsqueeze(2) * update
                n = c["decay"] * n + c["write"] * key
            else:
                beta = c["write"].unsqueeze(2)
                trans = eye - beta * key.unsqueeze(2) * key.unsqueeze(1)
                state = state @ d @ trans + beta * update
            out = (state @ coeff["query"].T).transpose(1, 2)
            if self.kind == "mlstm":
                denom = (n @ coeff["query"].T).abs().clamp_min(1)
                out = c["output"].unsqueeze(1) * out / denom.unsqueeze(2)
            outputs.append(out)
            states.append(state)
            normals.append(n)
        return torch.stack(outputs,1), torch.stack(states,1), torch.stack(normals,1)


def batch(size):
    ids = torch.randint(0,3,(size,6))
    vals = torch.rand(size,6,2)*2-1
    memory = torch.zeros(size,3,2)
    target = []
    for k,v in zip(ids.T, vals.transpose(0,1)):
        memory[torch.arange(size),k] = v
        target.append(memory.clone())
    return ids, vals, torch.stack(target,1)


def train(kind):
    torch.manual_seed(2026)
    head = Memory(kind)
    opt = torch.optim.AdamW(head.parameters(), lr=.04, weight_decay=.001)
    for _ in range(650):
        ids, vals, target = batch(96)
        outputs, _, _ = head(ids, vals)
        loss = F.mse_loss(outputs, target)
        opt.zero_grad()
        loss.backward()
        opt.step()
    with torch.no_grad():
        ids, vals, target = batch(1024)
        pred, _, _ = head(ids, vals)
        print(kind, "MAE", (pred-target).abs().mean().item())
        coeff = {k:t.tolist() for k,t in head.coefficients().items()}
        fixture = []
        for names in ("ABAC","ABCA","CCAA","BBCB"):
            keys = torch.tensor([["ABC".index(c) for c in names]])
            inputs = torch.tensor([[[1.,-.4],[.2,.9],[-.5,.3],[.8,-.7]]])
            out, states, normal = head(keys, inputs)
            fixture.append(dict(names=names, values=inputs[0].tolist(), outputs=out[0].tolist(),
                                states=states[0].tolist(), normal=normal[0].tolist()))
        return coeff,fixture


if __name__ == "__main__":
    models, fixtures = {}, {}
    for kind in NAMES:
        models[kind],fixtures[kind] = train(kind)
    for name, data in [("memory-weights.json",models),("training/memory-reference.json",fixtures)]:
        (ROOT/name).write_text(json.dumps(data,separators=(",",":"))+"\n")
