import { useEffect, useState } from "react";
import type { ProviderInfo, ProviderPreset, SettingsPublic } from "@shared/types";
import { api } from "../api";

export default function Settings() {
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [settings, setSettings] = useState<SettingsPublic | null>(null);
  const [preset, setPreset] = useState<ProviderPreset>("deepseek");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.providers(), api.settings()])
      .then(([p, s]) => {
        setProviders(p.providers);
        apply(s);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  function apply(s: SettingsPublic) {
    setSettings(s);
    setPreset(s.preset);
    setBaseUrl(s.baseUrl);
    setModel(s.model);
  }

  function onPreset(next: ProviderPreset) {
    setPreset(next);
    const info = providers.find((p) => p.id === next);
    if (info) {
      if (info.baseUrl) setBaseUrl(info.baseUrl);
      if (info.defaultModel && (!model || model === "deepseek-chat" || model === "gpt-4o-mini")) {
        setModel(info.defaultModel);
      }
    }
  }

  async function save() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const saved = await api.saveSettings({
        preset,
        baseUrl,
        model,
        apiKey: apiKey.trim() || undefined,
      });
      apply(saved);
      setApiKey("");
      setMessage("已保存到这台设备。密钥不会出现在安装包、项目文件或 Git 仓库里。");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="sub">Settings</p>
          <h1>设置</h1>
        </div>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {message && <p>{message}</p>}

      <div className="stack" style={{ maxWidth: 560 }}>
        <label className="field">
          服务
          <select value={preset} onChange={(e) => onPreset(e.target.value as ProviderPreset)}>
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <p className="muted small">{providers.find((p) => p.id === preset)?.hint}</p>
        <label className="field">
          Base URL
          <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.deepseek.com" />
        </label>
        <label className="field">
          模型名（可改）
          <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="deepseek-chat" />
        </label>
        <label className="field">
          API 密钥
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={settings?.hasKey ? settings.keyHint : "在此输入你自己的密钥"}
            autoComplete="off"
          />
        </label>
        <p className="muted small">
          密钥只保存在这台设备的本地数据库里，页面不会再次显示完整密钥，只会提示「已保存 · 末四位」。留空并保存表示保留原来的密钥。建立枢纽、出题和解答问题都需要先填好密钥。请不要把密钥发给任何人，也不要写进代码后提交到 Git。建立枢纽时会优先检索百度百科、有道词典等在中国大陆通常可直连的公开资料；已经查到国内资料就不会再等待维基百科。若设置里还填着 OpenAI 的地址，国内通常连不上，请改成 DeepSeek。连模型时如果系统 DNS 解析不到域名，会再用阿里、腾讯的加密 DNS 查询，并用原域名做证书校验。也可以在枢纽页查词，或上传 PDF、Word、多张照片来建立枢纽。整理路径时离开页面或暂时关掉应用，再打开会从已保存的进度继续，不会一直停在「正在整理」却没有按钮。
        </p>
        <button className="btn" disabled={busy} onClick={() => void save()}>
          保存设置
        </button>
      </div>
    </div>
  );
}
