from pathlib import Path
import json
import torch
from torch import nn
from torch.nn import functional as F

ROOT = Path(__file__).resolve().parents[1]
torch.set_num_threads(1)
torch.set_default_dtype(torch.float64)

class CopyLearner(nn.Module):
    def __init__(self, mlp):
        super().__init__()
        self.views = nn.Linear(1, 12)
        self.first = nn.Linear(4, 16 if mlp else 4)
        self.last = nn.Linear(16, 4) if mlp else None
        self.norm = nn.LayerNorm(4)
        self.readout = nn.Linear(4, 1)

    def initial(self, batch):
        layers = [self.first, self.last] if self.last else [self.first]
        return [param.expand(batch, *param.shape) for layer in layers for param in layer.parameters()]

    def apply_learner(self, x, params):
        def affine(h, w, b):
            return (w @ h.unsqueeze(-1)).squeeze(-1) + b
        h = affine(x, *params[:2])
        if self.last:
            h = affine(F.gelu(h, approximate="tanh"), *params[2:])
        return x + self.norm(h)

    def forward(self, tokens, rate, record=False):
        params = self.initial(tokens.size(0))
        outputs, frames = [], []
        for x in tokens.unbind(1):
            k, v, q = self.views(x[:,None]).chunk(3, -1)
            residual = self.apply_learner(k, params) - v
            loss = 0.5 * residual.square().sum(-1)
            grad = torch.autograd.grad(loss.sum(), params, create_graph=not record)
            params = [w-rate*g for w,g in zip(params,grad)]
            prediction = self.readout(self.apply_learner(q, params)).squeeze(-1)
            outputs.append(prediction)
            if record:
                frames.append(dict(k=k[0].tolist(), v=v[0].tolist(), q=q[0].tolist(),
                    loss=loss.item(), prediction=prediction.item(),
                    grad=torch.cat([g.flatten() for g in grad]).tolist(),
                    updated=torch.cat([w.flatten() for w in params]).tolist()))
        return torch.stack(outputs,1), frames

def train(mlp):
    torch.manual_seed(2026)
    net = CopyLearner(mlp)
    optim = torch.optim.AdamW(net.parameters(), lr=.008)
    for epoch in range(900):
        xs = torch.randint(-10,11,(64,4))/10
        y = F.pad(xs[:,:-1], (1,0))
        pred, _ = net(xs,.1)
        loss = F.mse_loss(pred,y)
        optim.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(net.parameters(), 1.)
        optim.step()
    inputs = torch.randint(-10,11,(1024,4))/10
    for rate in [0,.1]:
        pred, _ = net(inputs,rate)
        print("MLP",mlp,"rate",rate,"copy MAE",float((pred[:,1:]-inputs[:,:-1]).abs().mean().detach()))
    fixtures = []
    for seq,rate in [([1.,.2,-.5,.8],.1),([-1.,.2,-.5,.8],.1),([0.,0.,0.,0.],0.),([1.,-1.,1.,-1.],.2)]:
        pred, frames = net(torch.tensor([seq]),rate,True)
        print(seq,rate,pred.detach().tolist())
        fixtures.append(dict(xs=seq,rate=rate,frames=frames))
    return {name:param.tolist() for name,param in net.state_dict().items()}, fixtures

if __name__=="__main__":
    models, fixtures=zip(train(False),train(True))
    for name,data in [("ttt-weights.json",models),("training/ttt-reference.json",fixtures)]:
        (ROOT/name).write_text(json.dumps(data,separators=(",",":"))+"\n")
