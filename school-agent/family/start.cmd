@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0"
set "NODE_OPTIONS="
set "NODE_PATH="
if not exist "runtime\node.exe" goto missing
"runtime\node.exe" "school-agent\family\cli.mjs"
goto done
:missing
echo 没找到配套的运行文件，请先完整解压。
:done
popd
pause
endlocal
