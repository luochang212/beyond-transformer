import json
from pathlib import Path

import torch
from torch import nn
import torch.nn.functional as F

root = Path(__file__).resolve().parents[1]
torch.manual_seed(23)
torch.set_num_threads(1)
torch.set_default_dtype(torch.float64)
unit = lambda x: F.normalize(x, dim=-1)
target = torch.arange(4)
code = nn.Parameter(torch.randn(4, 3))
decoder = nn.Linear(3, 4, bias=False)
opt = torch.optim.Adam([code, *decoder.parameters()], lr=.04)
for _ in range(400):
    loss = F.cross_entropy(decoder(unit(code)), target)
    opt.zero_grad()
    loss.backward()
    opt.step()
emb = unit(code.detach())
read = decoder.weight.detach()
text = nn.Parameter(torch.randn(4, 3))
opt = torch.optim.SGD([text], lr=.1)
for _ in range(8):
    loss = F.cross_entropy(unit(text) @ read.T, target)
    opt.zero_grad()
    loss.backward()
    opt.step()
features = unit(text.detach())
initial = torch.eye(3) + .35 * torch.randn(3, 3)

def language(i, scale, shuffle):
    matrix = initial.clone().requires_grad_()
    goal = emb[(i+shuffle)%4]
    rows = []
    for _ in range(4):
        pred = unit(matrix @ features[i])
        logits = read @ pred
        lm = F.cross_entropy(logits, target[i])
        distance = 1 - goal @ pred
        loss = lm + scale * distance
        grad, = torch.autograd.grad(loss, matrix)
        matrix = matrix - .075 * grad
        rows.append([*pred.tolist(), lm.item(), distance.item(), *matrix.flatten().tolist()])
    return rows

def image(color, vertical, offset):
    x = torch.zeros(2, 6, 6)
    if vertical:
        x[color, :, offset:offset+2] = 1
    else:
        x[color, offset:offset+2, :] = 1
    return x.flatten()

samples = [(c,v,o,q) for c in range(2) for v in range(2) for o in range(5) for q in range(2)]
pixels = torch.stack([image(c,v,o) for c,v,o,q in samples])
queries = torch.eye(2).repeat(len(samples)//2,1)
labels = torch.tensor([2+v if q else c for c,v,o,q in samples])
visual = nn.Linear(74, 16)
predict = nn.Linear(16, 3)
def encode():
    return unit(predict(visual(torch.cat([pixels, queries],1)).tanh()))
opt = torch.optim.Adam([*visual.parameters(), *predict.parameters()], lr=.025)
for _ in range(180):
    loss = (1 - (encode()*emb[labels]).sum(1)).mean()
    opt.zero_grad()
    loss.backward()
    opt.step()
print('visual loss',loss.item())
assert (encode() @ read.T).argmax(1).equal(labels)
def layer(m):
    return [m.weight.tolist(), m.bias.tolist()]
weights = dict(emb=emb.tolist(),read=read.tolist(),text=features.tolist(),initial=initial.tolist(),visual=layer(visual),predict=layer(predict))
refs = dict(images=[[*args,*v] for args,v in zip(samples,encode().tolist())],language=[[i,s,k,language(i,s,k)] for i in range(4) for s in (0,.5,1) for k in range(2)])
for file, data in [('jepa-weights.json',weights),('training/jepa-reference.json',refs)]:
    (root/file).write_text(json.dumps(data, separators=(',',':'))+'\n')
for i in range(4):
    print(i,[r[3:5] for r in language(i,.5,0)])
