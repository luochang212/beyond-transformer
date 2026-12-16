import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { existsSync } from "node:fs";
import { defineConfig } from "vite";

function inference(server) {
  let worker;
  const queue = [];
  function start() {
    const child = spawn(".venv/bin/python", ["-u", "mamba.py"], {
      stdio: ["pipe", "pipe", "inherit"],
    });
    worker = child;
    createInterface({ input: child.stdout }).on("line", (line) =>
      queue.shift()?.(line),
    );
    function close() {
      if (worker !== child) return;
      worker = null;
      for (const reply of queue.splice(0))
        reply(
          JSON.stringify({
            errorMessage: "推理进程停止，请检查本机依赖和模型文件。",
          }),
        );
    }
    child.on("error", close);
    child.on("exit", close);
    child.stdin.on("error", () => child.kill());
  }
  server.httpServer?.once("close", () => worker?.kill());
  server.middlewares.use("/api/mamba", async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    const fail = (errorMessage) => res.end(JSON.stringify({ errorMessage }));
    if (
      req.method !== "POST" ||
      req.headers["content-type"] !== "application/json" ||
      !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
        req.socket.remoteAddress,
      ) ||
      req.headers["sec-fetch-site"] === "cross-site"
    )
      return fail("仅允许本机请求。");
    if (
      !existsSync(".venv/bin/python") ||
      !existsSync(".model/model.safetensors")
    )
      return fail("请在项目目录执行 npm run setup:mamba 安装推理环境和权重。");
    if (queue.length >= 4) return fail("本机推理队列已满，请稍后重试。");
    try {
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 16000) return fail("输入过长。");
      }
      const { text, layer, channel, feature } = JSON.parse(body);
      if (!worker) start();
      queue.push((line) => res.end(line));
      worker.stdin.write(
        JSON.stringify({ text, layer, channel, feature }) + "\n",
      );
    } catch {
      fail("请求格式错误。");
    }
  });
}
export default defineConfig({
  plugins: [
    {
      name: "local-mamba",
      configureServer: inference,
      configurePreviewServer: inference,
    },
  ],
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/.model/**",
        "**/.venv/**",
      ],
    },
    watch: { ignored: ["**/.model/**", "**/.venv/**"] },
  },
});
