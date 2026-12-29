import { execFile } from "node:child_process";
import { win32 } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

// フォルダ名には引用符や PowerShell の式が入ることがある。コマンドには埋め込まない。
const recycle = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName Microsoft.VisualBasic
[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory(
  $env:CUTLET_TRASH_TARGET,
  [Microsoft.VisualBasic.FileIO.UIOption]::OnlyErrorDialogs,
  [Microsoft.VisualBasic.FileIO.RecycleOption]::SendToRecycleBin,
  [Microsoft.VisualBasic.FileIO.UICancelOption]::ThrowException
)
`;

export async function moveToTrash(
  folder,
  platform = process.platform,
  execute = run,
) {
  if (platform === "win32" && !process.env.CUTLET_TRASH) {
    const powershell = win32.join(
      process.env.SystemRoot ?? "C:\\Windows",
      "System32",
      "WindowsPowerShell",
      "v1.0",
      "powershell.exe",
    );
    await execute(
      powershell,
      ["-NoProfile", "-NonInteractive", "-Command", recycle],
      {
        env: { ...process.env, CUTLET_TRASH_TARGET: folder },
        windowsHide: true,
      },
    );
    return;
  }
  // macOS の trash は -s が無いと、移せなくても成功として終わる。
  await execute(process.env.CUTLET_TRASH ?? "/usr/bin/trash", ["-s", folder]);
}
