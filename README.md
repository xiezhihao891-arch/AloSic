<p align="center">
  <img src="docs/brand/alpha.svg" width="128" height="128" alt="AloSic 图标：白底花体 α">
</p>

# AloSic

AloSic 是一个装在自己设备上的探索式学习软件：只要连好你自己的 AI，就可以为任意主题建立许多「学习枢纽」。应用会先检索这个领域的公开资料，再整理成由易到难的路径，一步一步带你学，直到比较熟练。还可以按学习进度出题考试、在学习时把句子存进笔记，并在「解答问题」专区针对某个枢纽提问。

软件图标是**白底、中间一个花体的希腊字母 α**（不是普通印刷体）。安装后，手机或电脑桌面上看到这个图标就是 AloSic。

数据、笔记和 API 密钥都只存在你自己的手机或电脑里，不会上传到作者的服务器，也不会写进 Git 仓库。

---

## 如何下载安装（给所有人，不用会写代码）

### 在 Android 手机上安装

1. 用手机自带的浏览器打开发布页：  
   **https://github.com/xiezhihao891-arch/AloSic/releases/latest**
2. 往下拉到 **Assets**（资源）一栏，点 **`AloSic-0.4.1.apk`** 下载。  
   也可以直接用这个文件链接：  
   https://github.com/xiezhihao891-arch/AloSic/releases/download/v0.4.1/AloSic-0.4.1.apk
3. 下载完成后点开这个文件。如果系统提示「禁止安装未知来源的应用」或「不信任此来源」：
   - 打开手机 **设置 → 安全 / 应用管理 / 应用权限**（不同品牌名称略有不同）
   - 允许当前使用的浏览器或「文件管理」**安装未知来源的应用**
   - 再回到刚才的安装包，点安装
4. 安装完成后，桌面上会出现白底花体 α 的 **AloSic** 图标。点开即可使用，不需要再开网页，也不需要电脑一直开着。
5. 第一次使用请先进入 **设置**，填写你自己的 API 密钥、Base URL 和模型名。密钥只保存在这台手机上，页面不会再次显示完整密钥，只会提示「已保存 · 末四位」。

这是自己签名的安装包，用于侧载，还没有上架 Google Play 或国内应用商店。系统可能会多问一次「是否仍要安装」，看清是 AloSic 后再继续即可。需要 Android 8.0 或更新系统。

### 在 Windows 电脑上安装

需要 64 位的 Windows 10 或更新系统。装好后直接双击打开，不必再开浏览器，也不必安装 Node.js。

1. 打开发布页：  
   **https://github.com/xiezhihao891-arch/AloSic/releases/latest**
2. 往下拉到 **Assets**（资源），推荐下载安装包 **`AloSic-Setup-0.4.1-windows-x64.exe`**。  
   直接链接：  
   https://github.com/xiezhihao891-arch/AloSic/releases/download/v0.4.1/AloSic-Setup-0.4.1-windows-x64.exe
3. 双击安装包。如果弹出「Windows 已保护你的电脑」或 SmartScreen 提示：点 **更多信息**，再点 **仍要运行**。看清名称是 AloSic 后再继续。这是自己打包的安装包，还没有购买 Windows 代码签名证书，系统常会多问一次。
4. 安装不需要管理员权限，默认会装到当前用户目录，并在桌面和开始菜单创建白底花体 α 的 **AloSic** 快捷方式。
5. 第一次使用请先进入 **设置**，填写你自己的 API 密钥、Base URL 和模型名。密钥只保存在这台电脑上。

如果你不想安装、只想解压即用：下载便携版 **`AloSic-0.4.1-windows-x64.zip`**  
https://github.com/xiezhihao891-arch/AloSic/releases/download/v0.4.1/AloSic-0.4.1-windows-x64.zip  
解压后保留整个文件夹，双击其中的 **AloSic.exe**。不要只单独拷走这一个 exe。

---

## 它能做什么

- **学习枢纽**：只要给一个学习主题就可以建立枢纽。应用会优先检索百度百科、有道词典等公开资料（维基百科若可访问也会引用），再用你连接的模型整理成由易到难的路径。一次只走一步，通过一个小检查后再进入下一步。可以随时复习已经学过的步骤。
- **直到比较熟练**：会记录当前进度、已完成的步骤和薄弱点。这里的「精通」是应用内的练习评估，不是证书或官方认定。
- **按进度考试**：可在枢纽里，或在「考试」页，让模型根据你已经学过的内容和薄弱点出题。客观题自动判分，简答题由模型点评。分数只是练习参考，不是官方考试成绩。
- **笔记**：学习或阅读解答时，右下角有一个小的「笔记」浮窗。在正文里长按（手机）或拖选（电脑）需要的句子，再点「将选中内容存入笔记」。笔记页可按枢纽查看、编辑和删除。
- **解答问题**：在「问答」专区先指定一个学习枢纽，再提问。模型只会结合该枢纽的主题、学习路径、进度和笔记来回答。回答里的句子同样可以选中后存入笔记。

### 在中国大陆使用

这一版（0.4.1）的目标是**不用 VPN 也能建立枢纽、学习和提问**。

- 模型调用走你在「设置」里填写的 API 地址。默认的 DeepSeek（`https://api.deepseek.com`，推荐模型 `deepseek-flash`）在中国大陆一般可以直连。官方 OpenAI（`api.openai.com`）通常不能直连，除非你的网络本身可以访问。
- 建立枢纽时的资料检索会**优先使用百度百科、有道词典**等在中国大陆通常可访问、且不必再注册额外密钥的公开来源。维基百科和 Wikidata 仍会尝试，连得上就补充引用，连不上会在大约数秒内跳过，不会长时间卡住，也不会编造这些出处。
- 若所有公开来源都连不上，仍会改用模型自己的知识整理路径，并在界面上说明没有外部出处。

本仓库的构建环境不在中国大陆，上面的国内可达性是依据这些站点的常规访问情况，以及接口在构建环境中可以正常返回真实词条；**尚未在大陆真机上实测**。

### 使用时请注意

- 建立枢纽、出题和提问都需要先在设置里填好你自己的 API 密钥，并且设备能访问你填写的模型服务。检索公开资料也需要网络。
- 如果公开资料检索失败，应用仍会尝试只用模型整理路径，并在界面上说明；不会编造不存在的出处链接。
- 检索不是付费搜索引擎。偏门主题在百科或词典里可能没有合适词条。
- 没有云同步：换设备或卸载应用后，本地枢纽和笔记不会自动跟着走。

---

## 从源码运行（可选，给开发者或用 Codex 继续改）

普通使用请直接下载上面的 Android 或 Windows 安装包，不必看这一节。

需要 Node.js 20 或更高版本。

```bash
git clone https://github.com/xiezhihao891-arch/AloSic.git
cd AloSic
npm install
npm run dev
```

浏览器打开 <http://127.0.0.1:5173>。枢纽、笔记和密钥都保存在浏览器本机数据库里。部分模型服务在网页里可能遇到跨域限制，请改用已安装的应用。想自己打包安装包：

```bash
# Android：先按 android/keystore.properties.example 在本地创建 gitignore 的 keystore.properties
# 不要把密码或 .keystore 文件提交到 Git
export ANDROID_SDK_ROOT=/path/to/android-sdk
npm run build:apk

# Windows（在 Linux 上交叉打包，需要 64 位 Wine 和 makensis）
npm run build:win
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

![学习枢纽](docs/hubs.png)

![学习步骤与笔记浮窗](docs/lesson-mobile.png)

![解答问题](docs/ask.png)

![按进度考试](docs/exam.png)

![笔记](docs/notes.png)

![设置](docs/settings.png)

## 许可

MIT License。见 [LICENSE](LICENSE)。
