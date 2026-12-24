---
title: UAV-DetTrack 无人机检测跟踪
description: VisDrone 上的 YOLOv8 检测与 ByteTrack 跟踪。高精度配置为 YOLOv8s 加 960 输入，轻量基线为 YOLOv8n 加 640 输入。
tags:
  - 项目档案
  - 目标检测
  - 无人机
  - YOLOv8
created: 2026-12-10
---

## 背景

UAV-DetTrack 在 VisDrone 航拍数据上做目标检测和多目标跟踪。画面里目标小、数量多，遮挡也常见。项目用 YOLOv8 出检测框，用 ByteTrack 把框连成轨迹。训练保留两套配置：YOLOv8s 配 960 输入，以及 YOLOv8n 配 640 输入。代码在本地，没有公开仓库。

## 技术栈

- 检测：YOLOv8s / YOLOv8n（Ultralytics 8.4.177）
- 跟踪：ByteTrack，参数在 `configs/bytetrack_uav.yaml`
- 数据：VisDrone DET，10 类；跟踪验证用 VisDrone MOT val 的 7 个序列
- 当前环境：Python 3.14、PyTorch 2.14.0+cu130、Ultralytics 8.4.177，RTX 4070 Laptop 8 GB
- 导出：`export_engine.py` 可导出 ONNX、TensorRT engine、OpenVINO、TorchScript
- 语言：Python

`utils/compat.py` 在导入 Ultralytics 之前处理两件事：当前环境里 `torch.__version__` 可能不是字符串，脚本用已安装包的版本号补回去；PyTorch 2.6 之后默认 `weights_only=True`，加载自训练权重会失败，因此对 `torch.load` 补上 `weights_only=False`。这个补丁只用于本项目自己的权重。

## 数据与训练

`prepare_visdrone.py` 把 VisDrone DET 的原始标注转成 YOLO 格式。转换时丢掉 `score=0` 的忽略框，以及 ignored、others 两类；框会裁到图像范围内，裁完面积为 0 的框也丢掉。输出在 `data/yolofmt`，图片默认做软链接，失败时改为复制。

数据配置是 `configs/visdrone.yaml`，10 类依次为 pedestrian、person、bicycle、car、van、truck、bus、motor、tricycle、awning-tricycle。

两组实验的差别在模型、输入分辨率和 batch：

| 实验 | 模型 / 输入 | Batch | 最佳轮 | Precision | Recall | mAP@50 | mAP@50-95 | best.pt |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| exp-3 | YOLOv8s / 960 | 8 | 84 | 61.32% | 48.82% | 51.14% | 30.16% | 22.6 MB |
| exp-2 | YOLOv8n / 640 | 16 | 81 | 46.92% | 34.65% | 34.18% | 18.86% | 6.5 MB |

指标取自各自 `results.csv` 里 mAP@50 最高的一行。exp-3 是第 84 轮，mAP@50-95 为 0.30155；exp-2 是第 81 轮。按 Ultralytics 的 fitness（0.1 × mAP@50 + 0.9 × mAP@50-95）计算，这两组的最高点也分别落在第 84 轮和第 81 轮，和 `best.pt` 的保存规则一致。

`best.pt` 的文件大小按 10^6 字节计：exp-3 为 22,552,810 字节，exp-2 为 6,498,410 字节。exp-3 的 mAP@50 比 exp-2 高 16.96 个百分点，相对高 49.6%；mAP@50-95 高 11.30 个百分点。权重大小约为 3.5 倍。

两组都训练 100 轮，`patience=20`，`close_mosaic=10`，`seed=0`。增强相同：mosaic 1.0、mixup 0.1、degrees 5、translate 0.1、scale 0.5、fliplr 0.5，HSV 为 0.015 / 0.7 / 0.4。到最佳轮时，exp-3 累计约 4.8 小时，exp-2 累计约 1.7 小时。跑满 100 轮后，`results.csv` 记录的累计时间分别约为 5.5 小时和 2.1 小时。

两组同时改了模型、输入尺寸和 batch，日志里的差距不能单独记到其中一项上。

`train_det.py` 的默认值已经是 YOLOv8s、960、batch 8。`eval_det.py` 的默认 `imgsz` 仍是 640，评估 exp-3 时要显式传入 `--imgsz 960`。

## 系统结构

```
VisDrone 标注 / 视频 / 摄像头 / MOT 序列
        │
        ▼
prepare_visdrone.py    标注转 YOLO 格式
        │
        ▼
train_det.py           YOLOv8 训练
        │
        ▼
eval_det.py            mAP / Precision / Recall
        │
        ▼
track.py               单路 ByteTrack
batch_track.py         MOT val 全部序列
        │
        ├──► run_demo.py         检测，或检测加跟踪
        ├──► run_demo_n640.py    轻量演示，默认 exp-2 与 640
        └──► export_engine.py    ONNX / TensorRT / OpenVINO / TorchScript
```

检测和跟踪分开跑。检测器逐帧出框，ByteTrack 先用高分框匹配，再用低分框做第二次关联。`track.py` 接受视频、图片目录和摄像头编号。输入若是带 `img1` 的 MOT 序列目录，脚本会改去读 `img1`。`stream=True`，长视频按帧消费。

`configs/bytetrack_uav.yaml` 的参数是：高分阈值 0.5，低分阈值 0.1，新轨迹阈值 0.6，轨迹缓冲 30 帧，匹配阈值 0.8，`fuse_score` 开启。

`batch_track.py` 遍历 MOT val 的序列目录。每个序列重新创建模型，避免上一段的跟踪状态带到下一段。当前 `runs/detect` 下有 7 个 `track_uav...` 输出目录，和这 7 个序列一一对应。输出里有画框结果；脚本默认同时写逐帧 txt。这些结果做过可视化检查。仓库里没有 MOTA、IDF1 的计算脚本。

## 演示与导出

`run_demo.py` 对视频或摄像头做逐帧检测。加上 `--track` 后走 ByteTrack。左上角统计板显示当前帧目标总数、数量最多的 5 类、跟踪 ID 数和累计平均 FPS。`--save` 把画框后的画面写成 mp4。`--no-display` 用于不弹窗的运行。默认权重是 exp-3 的 `best.pt`，默认输入 960，默认置信度 0.25。

`run_demo_n640.py` 复用同一套循环，只把默认权重换成 exp-2，默认输入换成 640。

`export_engine.py` 支持 `onnx`、`engine`、`openvino`、`torchscript`。`--half` 与 `--int8` 不能一起用；INT8 需要校准数据。脚本默认 `imgsz` 为 640，导出 960 模型时要传入 `--imgsz 960`。仓库里没有单独的机载推理脚本。

## 工程入口

```bash
# 高精度版本跟踪
python scripts/track.py \
  --weights runs/detect/exp-3/weights/best.pt \
  --source demo.mp4 --imgsz 960 --save

# MOT 验证集批量跟踪
python scripts/batch_track.py \
  --weights runs/detect/exp-3/weights/best.pt --imgsz 960

# 演示：检测加跟踪
python scripts/run_demo.py \
  --weights runs/detect/exp-3/weights/best.pt \
  --source demo.mp4 --track --save output.mp4

# 导出 ONNX
python scripts/export_engine.py \
  --weights runs/detect/exp-3/weights/best.pt \
  --format onnx --imgsz 960
```

## 结果与边界

检测这条链路可以从标注转换跑到训练、评估和权重导出。两组实验的指标能对上 `results.csv` 和 `best.pt`。

还缺这些记录：

- 跟踪没有 MOTA、IDF1，也没有和 SORT、BoT-SORT 的对照表。
- 演示程序会打印当次运行的平均 FPS。仓库里没有固定输入、固定权重的延迟表。
- 两组实验同时改了模型、分辨率和 batch。
- 导出脚本能生成部署格式。当前代码停在导出，没有后续的机载运行记录。

## 复盘

数据转换、训练、评估、单路跟踪、批量跟踪、演示和导出都有对应脚本。比较两套权重时，可以同时看 mAP 和文件大小。

后面若要补记录，先给 7 个 MOT 序列算跟踪指标，再在固定视频上分别测 exp-2 与 exp-3 的耗时。报告数字时固定权重、轮次和评估时的 `imgsz`。`eval_det.py` 与 `export_engine.py` 的默认输入都是 640，和 exp-3 的训练输入不一致。
