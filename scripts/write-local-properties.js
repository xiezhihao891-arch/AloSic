import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const sdk = process.env.ANDROID_SDK_ROOT || process.env.ANDROID_HOME;
if (!sdk) {
  console.error("请先设置 ANDROID_SDK_ROOT 或 ANDROID_HOME。");
  process.exit(1);
}
const file = path.resolve("android/local.properties");
const sdkDir = sdk.replace(/\\/g, "/");
fs.writeFileSync(file, `sdk.dir=${sdkDir}\n`, "utf8");
console.log("Wrote", file);
