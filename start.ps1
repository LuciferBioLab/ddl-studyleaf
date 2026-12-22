param([string]$Action='')
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
[Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)
$env:PYTHONUTF8='1'
$app=Get-Content package.json -Encoding UTF8 -Raw | ConvertFrom-Json
$homePath=if($env:STUDYLEAF_HOME){$env:STUDYLEAF_HOME}else{Join-Path $env:LOCALAPPDATA "DDL-StudyLeaf\$($app.name)"}
$homePath=[IO.Path]::GetFullPath($homePath)
if(($homePath+'\').StartsWith(($PSScriptRoot+'\'),[StringComparison]::OrdinalIgnoreCase)){throw '私有目录必须在仓库外'}
$env:STUDYLEAF_HOME=$homePath
function Run([string]$Exe,[string[]]$ArgList){ & $Exe @ArgList; if($LASTEXITCODE -ne 0){throw '操作未通过，请先检查上方提示。'} }
function PyTool([string]$tool,[string]$op=''){
 $a=@('-B','-X','utf8',"tools/$tool.py"); if($op){$a+=$op}
 if(Test-Path .venv/Scripts/python.exe){Run '.\.venv\Scripts\python.exe' $a}else{Run 'py' (@('-3')+$a)}
}
function Stamp([string[]]$Names){$alg=[Security.Cryptography.SHA256]::Create();try{return (($Names | ForEach-Object {$p=$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($_);[BitConverter]::ToString($alg.ComputeHash([IO.File]::ReadAllBytes($p))).Replace('-','')}) -join ':')}finally{$alg.Dispose()}}
$locks=Stamp @('package-lock.json','operators/package-lock.json','functions/review-lab/package-lock.json','requirements.lock')
$schema=Stamp @((Get-ChildItem db/*.sql|Sort-Object Name).FullName)
$template=Stamp @('cloudbaserc.example.json','.env.example')
$statePath=Join-Path $homePath 'installation.json'
function Overview {
 Write-Host "`n$($app.name)  $($app.version)  |  私有目录：$homePath" -ForegroundColor Cyan
 $old=$null
 if(Test-Path $statePath){try{$old=Get-Content $statePath -Raw -Encoding utf8|ConvertFrom-Json}catch{Write-Warning '安装记录需检查'}}
 if(!(Test-Path node_modules/@electric-sql/pglite) -or $old.locks -ne $locks){Write-Host '首次使用或依赖变化 → 02 安装。' -ForegroundColor Yellow}
 if(!(Test-Path .venv/Scripts/python.exe) -or !(Test-Path operators/node_modules/@aweray/hsk-cli)){Write-Host '管理依赖不完整，云端操作前请 02 选 Y。'}
 if(!(Test-Path (Join-Path $homePath 'cloudbaserc.json')) -or $old.template -ne $template){Write-Host '配置缺失或模板变化 → 03 核对，不覆盖。'}
 if($old.schema -ne $schema){Write-Host '首次使用或 SQL 清单变化 → 对照文档，14 手动核对；不自动迁移。'}
}
function Setup {
 Run 'npm.cmd' @('ci','--ignore-scripts','--no-audit','--no-fund')
 if((Read-Host '是否一并安装管理、发布和浏览器测试依赖？输入 Y') -eq 'Y'){
  foreach($p in @('operators','functions/review-lab')){Run 'npm.cmd' @('ci','--prefix',$p,'--ignore-scripts','--no-fund','--no-audit')}
  Run 'py' @('-3','-m','venv','.venv')
  Run '.\.venv\Scripts\python.exe' @('-m','pip','install','-r','requirements.lock')
  Run '.\node_modules\.bin\playwright.cmd' @('install','chromium','webkit')
 }
 [IO.Directory]::CreateDirectory($homePath)|Out-Null
 $prior=$null;if(Test-Path $statePath){$prior=Get-Content $statePath -Encoding utf8 -Raw |ConvertFrom-Json}
 $record=@{locks=$locks;schema=$prior.schema;template=$prior.template}
 if((Read-Host '已人工对照 SQL 和配置模板？输入 Y 仅记录本机版本，不修改数据库') -eq 'Y'){$record.schema=$schema;$record.template=$template}
 $record |ConvertTo-Json|Set-Content $statePath -Encoding utf8
}
function TaskLocal($op){PyTool 'operator_console' $op}
function RunTests {
 $save=$env:STUDYLEAF_HOME;$env:STUDYLEAF_HOME=Join-Path $env:TEMP ('leaf-test-'+[guid]::NewGuid())
 try{
  Run 'npm.cmd' @('run','verify')
  $a=@('-B','-m','unittest','discover','-s','tests')
  if(Test-Path .venv/Scripts/python.exe){Run '.\.venv\Scripts\python.exe' $a}else{Run 'py' (@('-3')+$a)}
 }finally{$env:STUDYLEAF_HOME=$save}
}
function RunAction($n){
 switch($n){
 '01'{foreach($e in @('git','node','npm.cmd','py')){if(Get-Command $e -ErrorAction SilentlyContinue){& $e --version}else{Write-Warning "请安装 $e"}};Overview}
 '02'{Setup}
 '03'{switch(Read-Host '回车：创建配置模板 | E：编辑 | M：原电脑旧项目导入（Pro） | N：全新空环境生成主管密钥'){
  'M'{if(Test-Path tools/legacy.py){PyTool 'legacy'}else{Write-Host '仅限 Pro'}}
  'E'{TaskLocal 'init'; & notepad.exe (Join-Path $homePath 'cloudbaserc.json')}
  'N'{PyTool 'vault'}
  ''{TaskLocal 'init'} }}
 '04'{$d=Join-Path $homePath 'preview';if((Test-Path $d) -and (Read-Host '输入 Y 同时载入已审核的本机预览资料；回车仅内置演示') -eq 'Y'){Run 'node' @('examples/local.cjs',$d)}else{Run 'node' @('examples/local.cjs')}}
 '06'{switch(Read-Host '1 已登记列表 | 2 旧模板 Drop 接入 | 3 修改网址映射 | 4 导出空入口 ZIP | 5 读取自有 Drop 单页 | 6 导入本地 HTML'){
 '1'{TaskLocal 'list'} '2'{PyTool 'connect_ui'} '3'{TaskLocal 'link'} '4'{TaskLocal 'gate'} '5'{TaskLocal 'fetch'} '6'{TaskLocal 'html'} }}
 '07'{TaskLocal 'html'}
 '11'{switch(Read-Host '1 发布通用预览 | 2 更新原格式资料 | 3 回滚'){'1'{TaskLocal 'publish'} '2'{PyTool 'manage_books'} '3'{PyTool 'manage_books' '--rollback'}}}
 '12'{switch(Read-Host 'U 仅更新已有代码 | C 新建函数 | F 新环境演示文件 | R 新增路由 | D 单次数据库脚本'){
 'U'{PyTool 'deploy' 'update'} 'C'{PyTool 'deploy' 'create'} 'F'{PyTool 'deploy' 'fixtures'} 'R'{PyTool 'deploy' 'route'} 'D'{$id=Read-Host '仅限已备份的目标，输入 SQL 文件名（不含 .sql），留空取消';if($id){PyTool 'database' $id}}}}
 '14'{if((Read-Host '将只读查询外部配置中的腾讯云环境和数据库，输入 Y 确认') -eq 'Y'){TaskLocal 'status'}}
 '15'{RunTests}
 '16'{Overview;if(!(Test-Path .git)){Write-Host '这是 ZIP，请下载新版本到空目录。'}elseif((Read-Host '输入 Y 从 origin 获取提交信息，不合并') -eq 'Y'){Run 'git' @('fetch','origin');git status -sb}}
 default{if($n -in @('05','08','09','10','13')){
  $choice=Read-Host '回车：本地演示（按终端地址进入后台） | C：云端管理工具 | 13 另可 E 加密导出 / I 恢复主管密钥'
  if($choice -eq 'C'){PyTool 'admin'}elseif(!$choice){RunAction '04'}elseif($n -eq '13'){if($choice -eq 'E'){PyTool 'transfer' 'export'}elseif($choice -eq 'I'){PyTool 'transfer' 'import'}}
 }else{Write-Host '编号无效'}}
 }
}
Overview
if($Action){if($Action -ne '17'){RunAction $Action};exit}
do{
 Write-Host '01 环境检查      02 安装依赖       03 配置/旧机迁移'
 Write-Host '04 本机演示      05 管理员后台     06 科目/Drop 入口'
 Write-Host '07 导入 HTML     08 批量发码       09 查码和设备'
 Write-Host '10 冻结撤销解绑  11 增量更新/回滚  12 腾讯云部署'
 Write-Host '13 备份与恢复    14 云端连接检查   15 自动化测试'
 Write-Host '16 检查更新      17 退出'
 $n=(Read-Host '请选择').Trim().PadLeft(2,'0');if($n -eq '17'){break}
 try{RunAction $n}catch{Write-Warning $_.Exception.Message}
}while($true)

