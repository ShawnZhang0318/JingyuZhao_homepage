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

滚动或点击首屏按钮进入桌面。反向滚动可回到封面。在书桌上横拖查看不同侧面，点击书面打开。右页目录可以直接点选，翻页也支持左右方向键和触屏横划。Home 回到目录，Esc 退出作品或合书。手机竖屏使用「查看左页」「查看右页」切换阅读侧。

海河样章的齿形纸盘可拖动。点击纸景或「进入作品」进入对应世界。从河岸切换到桥畔，在策展空间选择展品，在放映室装入圆片、拨动蓝色拨杆切换左右双窗、播放或暂停影像，在摄影空间切换植物光印。退出会回到原书页。

胶片章节可直接从 http://127.0.0.1:4317/#film 打开。「沿途」的七对旅途影像是生成的概念样片，「植物暗房」的画格取自项目自制测试影片。具体画格顺序与双窗横竖构图在 src/world-content.js 中配置。

## 素材与工程入口

| 内容 | 路径 |
| --- | --- |
| 章节、文字、资源与作品入口 | src/content.js、src/world-content.js |
| 摄影首屏镜头标定 | src/calibration.js、reference/analysis/calibrate.py |
| 翻页、纸张印刷与机关 | src/book.js、src/print.js、src/paper.js |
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

运行时依赖保存在本项目，作品世界按需加载。浏览器回归使用已安装的 Microsoft Edge。先启动本地服务器，再运行 `npm.cmd test`。生产构建使用 `npm.cmd run build`。GitHub Pages 从 gh-pages 分支根目录提供构建文件。发布时运行 npm run build -- --base /JingyuZhao_homepage/，将 dist 内容与 .nojekyll 一同更新到该分支。第三方参考视频、逐帧截图和参考社交平台截图保留在本机。

