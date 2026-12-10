$previewRoot = $PSScriptRoot
$pidFile = Join-Path $previewRoot '.runtime/server.pid'
if (-not (Test-Path -LiteralPath $pidFile)) { Write-Output '没有登记的后台预览进程。'; return }
$previewPid = [int](Get-Content -LiteralPath $pidFile)
$previewProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$previewPid"
$listener = Get-NetTCPConnection -LocalPort 4317 -State Listen -ErrorAction SilentlyContinue
if ($previewProcess.Name -eq 'node.exe' -and $previewProcess.CommandLine -match 'vite[/\\]bin[/\\]vite.js' -and $previewProcess.CommandLine -match '--port 4317' -and $listener.OwningProcess -contains $previewPid) {
  Stop-Process -Id $previewPid
  Write-Output '本地预览已停止。'
} else {
  Write-Output '未找到与本项目 PID、Vite 命令行及监听端口均匹配的进程。'
}
