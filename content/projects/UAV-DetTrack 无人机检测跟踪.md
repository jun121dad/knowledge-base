---
title: UAV-DetTrack 无人机检测跟踪
tags:
  - 项目档案
  - 目标检测
  - 无人机
  - YOLOv8
created: 2026-12-10
---

# UAV-DetTrack：轻量化无人机目标检测与跟踪系统

## 背景

UAV-DetTrack 是面向 VisDrone 航拍场景的目标检测与多目标跟踪项目。无人机视角下目标小、密度高，遮挡和运动模糊都很常见，直接用通用数据集预训练的模型，效果通常不稳定。

项目用 YOLOv8 系列做检测，用 ByteTrack 做跟踪，训练了一个 960 输入的高精度版本，同时保留 640 输入的轻量基线，用来比较精度、模型体积和部署成本。项目是挑战杯参赛作品，代码在本地开发，尚未公开托管。

## 技术栈

- 检测：YOLOv8s / YOLOv8n（Ultralytics）
- 跟踪：ByteTrack
- 数据：VisDrone DET，10 类航拍目标
- 训练：README 记录为 Python 3.14、PyTorch 2.6.0 + CUDA 12.4、Ultralytics 8.4.177，RTX 4070 Laptop 8 GB
- 部署：ONNX / TensorRT / OpenVINO / TorchScript 导出
- 语言：Python

## 数据与训练

VisDrone 原始标注先转成 YOLO 格式，再按训练集、验证集、测试集组织。数据配置在 `configs/visdrone.yaml`，覆盖 10 类：pedestrian、person、bicycle、car、van、truck、bus、motor、tricycle、awning-tricycle。

两组实验的差异主要在模型和输入分辨率：

| 实验 | 模型 / 输入 | Batch | 最佳轮 | Precision | Recall | mAP@50 | mAP@50-95 | best.pt |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| exp-3 | YOLOv8s / 960 | 8 | 84 | 61.32% | 48.82% | 51.14% | 30.16% | 22.6 MB |
| exp-2 | YOLOv8n / 640 | 16 | 81 | 46.92% | 34.65% | 34.18% | 18.86% | 6.5 MB |

表中取 `results.csv` 里 mAP@50 最高的轮次：exp-3 是第 84 轮，exp-2 是第 81 轮。按 Ultralytics 的 fitness 规则（0.1 × mAP@50 + 0.9 × mAP@50-95），这两轮也分别是两组实验的 fitness 最高点，和 `best.pt` 的保存逻辑一致。README 里的 51.1 / 30.2 和 34.2 与本表一致，差别只是有效数字。

从 exp-2 到 exp-3，mAP@50 提升 17.0 个百分点，相对提升 49.6%；mAP@50-95 提升 11.3 个百分点。代价是 `best.pt` 从 6.5 MB 涨到 22.6 MB，约 3.5 倍。

训练统一跑 100 epochs，`patience=20`，`close_mosaic=10`。两组使用同一套增强：mosaic 1.0、mixup 0.1、degrees 5、translate 0.1、scale 0.5、fliplr 0.5；主要差异是模型、输入尺寸和 batch。到最佳轮的累计训练时间约 4.8 小时，exp-2 约 1.7 小时。

项目没有做严格的单变量消融，因此不能把全部提升单独归因于 960 输入或模型容量；更准确的说法是：更大的模型、更高的输入分辨率，以及对应的训练配置共同带来了这组结果。

## 系统结构

```
VisDrone 标注 / 视频 / 摄像头
        │
        ▼
prepare_visdrone.py   标注转 YOLO 格式
        │
        ▼
train_det.py          YOLOv8 训练
        │
        ▼
eval_det.py           mAP / P / R 评估
        │
        ▼
track.py              ByteTrack 多目标跟踪
        │
        ├──► run_demo.py        实时可视化与功能开关
        └──► export_engine.py   ONNX / TensorRT / OpenVINO / TorchScript
```

检测和跟踪是分离的：检测器逐帧输出目标框，ByteTrack 用高分框和低分框做两阶段关联。`track.py` 支持视频、图片序列和摄像头输入；传入 VisDrone MOT 目录时，会自动寻找 `img1` 子目录。

跟踪参数放在 `configs/bytetrack_uav.yaml`：高分阈值 0.5、低分阈值 0.1、新轨迹阈值 0.6、轨迹缓冲 30 帧、匹配阈值 0.8，并开启 `fuse_score`。低分框不会直接丢弃，而是用来把被遮挡或短暂漏检的目标接回已有轨迹。

目前已在 7 个 VisDrone MOT 序列上跑通跟踪，输出保存在 `runs/detect/track_uav...` 下。跟踪结果只做了可视化验证，还没有计算 MOTA、IDF1 等定量指标，评估脚本尚未落地。

## 关键设计

1. **用 960 输入解决小目标。** 航拍目标在 640 输入下很容易只剩十几个像素，提到 960 后，小目标的召回明显更重要。这个选择直接换来了 exp-3 的精度，但也让训练和推理成本上升。
2. **保留 640 轻量基线。** exp-2 不是失败版本，而是部署侧的下界：6.5 MB 的权重更适合边缘设备，也给“精度换体积”提供了可量化的参照。
3. **ByteTrack 的低分框回收。** 无人机画面里目标经常被建筑、树木或其他目标短时遮挡。只用高分框会让轨迹频繁断开，低分框二次匹配能减少这类 ID 切换。
4. **导出链路完整。** `export_engine.py` 支持 ONNX、TensorRT engine、OpenVINO 和 TorchScript，参数包含 FP16 和 INT8；INT8 需要校准数据。机载端 `run_uav.py` 默认加载 ONNX，目标 30 FPS，面向 Jetson / RK3588 这类平台。
5. **Demo 里做了几组自适应实验。** `run_demo.py` 提供自适应分辨率、自适应置信度、切片显示和 ReID 开关：目标数多时切到 960，少时回到 640；置信度阈值按目标密度在 0.35 / 0.25 / 0.15 之间调整；目标密集时显示 2×2 切片框；ReID 用丢失轨迹的 ROI 做二次检测尝试。

## 工程入口

```bash
# 高精度版本跟踪
python scripts/track.py \
  --weights runs/detect/exp-3/weights/best.pt \
  --source demo.mp4 --imgsz 960 --save

# 导出 ONNX
python scripts/export_engine.py \
  --weights runs/detect/exp-3/weights/best.pt \
  --format onnx --imgsz 960
```

## 结果与边界

检测部分是这个项目最扎实的部分：数据转换、训练、评估、跟踪和导出都有独立脚本，指标和权重能对上。

但下面这些边界需要说清楚：

- **没有 MOT 定量评估。** 跟踪只验证了能跑通，没有 MOTA / IDF1，也没有和 SORT、BoT-SORT 做对比。
- **没有统一的 FPS 基准。** README 里提到推理速度很快，但项目没有保留标准化的延迟表，所以这里不写具体帧率。
- **没有严格消融。** exp-2 和 exp-3 同时改了模型、输入尺寸和 batch，不能把增益拆成单变量贡献。
- **Demo 的自适应功能仍是原型。** `--adaptive` 和 `--track` 在当前主循环里是互斥分支，不能同时启用；SAHI 目前只画切片框，没有真正对每个切片推理再融合；ReID 只记录了丢失轨迹的 ID，ROI 二次检测还没有闭环。
- **机载端未做飞行验证。** `run_uav.py` 是 Jetson / RK3588 的推理原型，不是已经上过飞机的成品。

这些不影响检测和跟踪主链路的可复现性，但它们是项目从“能跑”走到“能交付”之间必须补的工程债。

## 复盘

做得好的地方，是把数据、训练、评估、跟踪、导出串成了一条能重复跑的链路，并且同时保留了精度版本和轻量版本。这样讨论模型时，不只看 mAP，也能看到权重体积和部署代价。

需要补的地方很明确：先加 MOT 评估，把跟踪从“看起来能用”变成“可以比较”；再把 SAHI 的切片推理和 NMS / WBF 融合补上；ReID 需要真正的 appearance embedding，而不是只存轨迹 ID；最后补 RTX 4070 和 Jetson 上的 FPS / 延迟基准，给机载端一个可信的运行边界。

最大的收获是：航拍小目标首先是个分辨率问题，但分辨率不是免费午餐。每提升一点 mAP，都要用模型体积、训练时间和推理延迟来换。公开结果时必须固定权重、轮次和评估口径，否则同一组实验很容易写出几个不同的数字。
