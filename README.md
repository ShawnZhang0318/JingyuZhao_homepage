# BareBranches · 枯枝

这是一个在浏览器中实时渲染的六章立体摄影书原型。主入口为 http://127.0.0.1:4317/ 。直接检查闭合实体书可使用 http://127.0.0.1:4317/#desk 。

线上体验见 [GitHub Pages](https://shawnzhang0318.github.io/JingyuZhao_homepage/)，也可[直接打开胶片观片器](https://shawnzhang0318.github.io/JingyuZhao_homepage/#film)。

## 运行

在本目录打开 PowerShell。需要 Node.js 22.12 或更高版本、本地浏览器及 WebGL 2。

```powershell
npm.cmd ci
npm.cmd run dev
```

前台服务器按 Ctrl+C 停止。本次交付时已启动的后台服务器可以从本目录运行以下命令停止。脚本会核实进程属于本项目。

```powershell
.\stop-preview.ps1
```

## 操作

首屏即为实时三维书桌。点书封或「打开作品集」直接开书，滚轮可拉远或推近，横拖可查看侧面。右页目录可以直接点选，翻页也支持左右方向键和触屏横划。Home 回到目录，Esc 退出作品或合书。手机竖屏使用「查看左页」「查看右页」切换阅读侧。

海河样章的齿形纸盘可拖动，其他三个作品章节可左右拖动红色纸签，也可用上下方向键移动。「星月之声」的纸签从左至右走过一次完整的月相变化，正中为满月。可点选上方月相刻度，或用上下方向键逐格移动。翻回原章节时会保留这次阅读中的纸盘角度和纸签位置。点击纸景或「进入作品」进入对应世界。从河岸切换到桥畔，在策展空间选择展品，在放映室装入圆片、拨动蓝色拨杆切换左右双窗、播放或暂停影像，在摄影手记里点开雨幕。退出会回到原书页。

[摄影手记 · 雨幕](http://127.0.0.1:4317/#photo) 使用 [Haichao Li 的 Undertow](public/undertow/UPSTREAM.md)。滚轮或双指缩放，拖动平移。用鼠标点一束光，或在手机上轻点选中、再点展开照片流。点照片可放大，Esc 逐层返回，左上角「返回书页」直接回到纸景。键盘支持左右选光丝、回车展开、加减键缩放、空格暂停。照片来自 src/world-content.js 的三张植物光印概念样张。设备无法初始化雨幕时可在原相框展厅里浏览。

胶片章节可直接从 http://127.0.0.1:4317/#film 打开。「沿途」的七对旅途影像是生成的概念样片，「植物暗房」的画格取自项目自制测试影片。具体画格顺序与双窗横竖构图在 src/world-content.js 中配置。

## 素材与工程入口

| 内容 | 路径 |
| --- | --- |
| 章节、文字、资源与作品入口 | src/content.js、src/world-content.js |
| 摄影首屏镜头标定 | src/calibration.js、reference/analysis/calibrate.py |
| 翻页、纸张印刷与机关 | src/book.js、src/print.js、src/paper.js |
| 立纸弯曲、纸撑接点与纸面材质 | src/paper-flex.js、src/paper-stock.js |
| 摄像机、状态、环境光 | src/main.js、src/daylight.js、src/garden-focus.js |
| 四个作品世界 | src/worlds.js |
| 实体书桌与相机可编辑源文件 | blender/scenes/studio.blend |
| 双目观片器可编辑源文件 | blender/models/projector.blend |
| 运行时模型与媒体 | public/models、public/media、public/textures |
| 原视频及审片记录 | reference/video、reference/keyframes、reference/analysis/README.md |
| 视觉决定与实测证据 | design/decisions.md、review/README.md |

书桌制作使用 Blender 5.3。更换桌面纹理时先执行材质脚本，再导出 GLB。工作站的 Blender 路径可按安装位置调整。

```powershell
python blender/scripts/bake_surfaces.py
python blender/scripts/wood_finish.py
& 'D:/Develop/blender.exe' -b --factory-startup --python-exit-code 5 --python blender/scripts/build_studio.py
& 'D:/Develop/blender.exe' -b --factory-startup --python-exit-code 5 --python blender/scripts/build_projector.py
```

运行时依赖保存在本项目，作品世界按需加载。浏览器回归使用已安装的 Microsoft Edge。先启动本地服务器，再运行 `npm.cmd test`。触屏雨幕和书页边界测试分别运行 `node tests/rain.mjs` 和 `node tests/review-regressions.mjs`。生产构建使用 `npm.cmd run build`。GitHub Pages 从 gh-pages 分支根目录提供构建文件。发布时运行 npm run build -- --base /JingyuZhao_homepage/，将 dist 内容与 .nojekyll 一同更新到该分支。第三方参考视频、逐帧截图和参考社交平台截图保留在本机。

