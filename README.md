<p align="center">
  <img src="docs/brand/alpha.svg" width="128" height="128" alt="AloSic 图标：白底花体 α">
</p>

# AloSic

AloSic 是一个装在自己设备上的题库软件：把试卷（PDF、Word 或图片）做成可以在线练习的题库，支持错题本、听力、作文评分，也可以用你自己的 AI 密钥生成答案或相似卷。

软件图标是**白底、中间一个花体的希腊字母 α**（不是普通印刷体）。安装后，手机桌面上看到这个图标就是 AloSic。

数据和图标、API 密钥都只存在你自己的手机或电脑里，不会上传到作者的服务器，也不会写进 Git 仓库。

---

## 如何下载安装（给所有人，不用会写代码）

### 在 Android 手机上安装

1. 用手机自带的浏览器打开发布页：  
   **https://github.com/xiezhihao891-arch/AloSic/releases/latest**
2. 往下拉到 **Assets**（资源）一栏，点 **`AloSic-0.2.0.apk`** 下载。  
   也可以直接用这个已验证可打开的文件链接：  
   https://github.com/xiezhihao891-arch/AloSic/releases/download/v0.2.0/AloSic-0.2.0.apk
3. 下载完成后点开这个文件。如果系统提示「禁止安装未知来源的应用」或「不信任此来源」：
   - 打开手机 **设置 → 安全 / 应用管理 / 应用权限**（不同品牌名称略有不同）
   - 允许当前使用的浏览器或「文件管理」**安装未知来源的应用**
   - 再回到刚才的安装包，点安装
4. 安装完成后，桌面上会出现白底花体 α 的 **AloSic** 图标。点开即可使用，不需要再开网页，也不需要电脑一直开着。
5. 第一次使用请先进入 **设置**，填写你自己的 API 密钥、Base URL 和模型名。密钥只保存在这台手机上，页面不会再次显示完整密钥。

这是自己签名的安装包，用于侧载，还没有上架 Google Play 或国内应用商店。系统可能会多问一次「是否仍要安装」，看清是 AloSic 后再继续即可。

### 在 Windows 电脑上安装

这一版还**没有**打出 Windows 安装包，请不要在 Releases 里找 `.exe`。如果需要在电脑上用，请暂时看下面的「从源码运行」。以后如果发布了 Windows 安装包，会放在同一个 [Releases](https://github.com/xiezhihao891-arch/AloSic/releases/latest) 页面，并在本说明里更新。

---

## 它能做什么

- 上传试卷：PDF、`.docx`、常见图片，或直接粘贴文字
- 先校对提取出的文字，再切成题目（按规则切题，或用已连接的模型切题）
- 答案可由你上传 / 粘贴，也可让模型生成参考答案
- 在线逐题练习或整卷考试，可选计时
- 客观题自动判分；简答题可在交卷时让模型辅助判断
- 语文作文、英语作文可进行 AI 辅助评分（**不是**高考、会考或 CET 官方分数）
- 英语听力：上传 mp3 / wav / m4a，练习时可设置播放次数
- 错题本：答错或标为「不确定」的题目可按科目筛选、重练、标记已掌握
- 相似卷：按原卷结构让模型生成一套新题，保存后即可练习

科目标签由你自己填写，例如：数学、英语、语文、化学、药学。

### 使用时请注意

- 扫描件、手写、模糊照片的识别会不准，请务必自己校对。第一次识别需要联网，下载中英文语言包到本机。
- 复杂排版或公式图，建议用 AI 切题后再手改。
- Word 里如果题目只存在于图片中，需要另外上传图片。
- 作文分和相似卷的质量取决于你连接的模型，只供练习参考。
- 没有云同步：换手机或卸载应用后，本地题库不会自动跟着走。

---

## 从源码运行（可选，给开发者或用 Codex 继续改）

普通使用请直接下载上面的 APK，不必看这一节。

需要 Node.js 20 或更高版本。

```bash
git clone https://github.com/xiezhihao891-arch/AloSic.git
cd AloSic
npm install
npm run dev
```

浏览器打开 <http://127.0.0.1:5173>。现在的开发预览已经是纯前端：试卷、密钥和听力都保存在浏览器本机数据库里，不必再开一个 Node 服务器。想自己打包 Android 安装包，需要本机安装 JDK 与 Android SDK，然后：

```bash
# 先按 android/keystore.properties.example 在本地创建 gitignore 的 keystore.properties
# 不要把密码或 .keystore 文件提交到 Git
export ANDROID_SDK_ROOT=/path/to/android-sdk
npm run build:apk
```

测试：

```bash
npm test
```

在仓库根目录运行 `codex`，可按 `AGENTS.md` 继续开发。请不要让任何助手把 API 密钥或签名密码写进代码、示例或提交记录。

---

## 界面与图标

![图标](docs/brand/alpha-512.png)

![桌面图标示意](docs/launcher-homescreen.png)

![题库](docs/papers.png)

![上传与校对](docs/upload.png)

![练习](docs/practice.png)

![设置](docs/settings.png)

## 许可

MIT License。见 [LICENSE](LICENSE)。
