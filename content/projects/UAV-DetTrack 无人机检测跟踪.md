---
title: UAV-DetTrack 无人机检测跟踪
description: VisDrone 上的 YOLOv8 检测与 ByteTrack 跟踪，960 高精度版本对照 640 轻量基线。
tags:
  - 项目档案
  - 目标检测
  - 无人机
  - YOLOv8
created: 2026-12-10
---

## 背景

UAV-DetTrack 面向 VisDrone 航拍场景，完成目标检测与多目标跟踪。该场景机位较高，目标尺度小、分布密集，遮挡与运动模糊较为常见。直接使用在通用数据集上预训练的检测模型时，检测框的稳定性不足。

项目以 YOLOv8 系列完成检测，以 ByteTrack 完成跟踪。训练配置包括输入分辨率为 960 的高精度版本，以及输入分辨率为 640 的轻量基线，用于比较检测精度、模型体积与部署成本。代码在本地开发，尚未公开托管。

## 技术栈

- 检测：YOLOv8s / YOLOv8n（Ultralytics）
- 跟踪：ByteTrack
- 数据：VisDrone DET，10 类航拍目标
- 训练环境：Python 3.14、PyTorch 2.6.0 + CUDA 12.4、Ultralytics 8.4.177，RTX 4070 Laptop 8 GB
- 部署：ONNX / TensorRT / OpenVINO / TorchScript 导出
- 语言：Python

## 数据与训练

VisDrone 原始标注首先转换为 YOLO 格式，再按训练集、验证集与测试集组织。数据配置位于 `configs/visdrone.yaml`，覆盖 10 类：pedestrian、person、bicycle、car、van、truck、bus、motor、tricycle、awning-tricycle。

两组实验的主要差异在于模型规模与输入分辨率：

| 实验 | 模型 / 输入 | Batch | 最佳轮 | Precision | Recall | mAP@50 | mAP@50-95 | best.pt |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| exp-3 | YOLOv8s / 960 | 8 | 84 | 61.32% | 48.82% | 51.14% | 30.16% | 22.6 MB |
| exp-2 | YOLOv8n / 640 | 16 | 81 | 46.92% | 34.65% | 34.18% | 18.86% | 6.5 MB |

表中指标取自 `results.csv` 中 mAP@50 最高的轮次：exp-3 为第 84 轮，exp-2 为第 81 轮。按照 Ultralytics 的 fitness 规则（0.1 × mAP@50 + 0.9 × mAP@50-95），上述轮次亦分别为两组实验的 fitness 最高点，与 `best.pt` 的保存逻辑一致。README 中的 51.1 / 30.2 与 34.2 与本表一致，差异仅在有效数字。

由 exp-2 至 exp-3，mAP@50 提升 17.0 个百分点，相对提升 49.6%；mAP@50-95 提升 11.3 个百分点。相应代价是 `best.pt` 由 6.5 MB 增至 22.6 MB，约为 3.5 倍。

训练统一进行 100 个 epoch，`patience=20`，`close_mosaic=10`。两组采用相同的数据增强：mosaic 1.0、mixup 0.1、degrees 5、translate 0.1、scale 0.5、fliplr 0.5；主要差异为模型、输入尺寸与 batch。达到最佳轮次的累计训练时间约为 4.8 小时，exp-2 约为 1.7 小时。

实验未进行严格的单变量消融，因此不能将全部提升单独归因于 960 输入或模型容量。更准确的结论是：更大的模型、更高的输入分辨率，以及相应的训练配置共同形成了上述结果。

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

检测与跟踪相互分离：检测器逐帧输出目标框，ByteTrack 依据高分框与低分框执行两阶段关联。`track.py` 支持视频、图片序列与摄像头输入；当输入为 VisDrone MOT 目录时，会自动查找 `img1` 子目录。

跟踪参数位于 `configs/bytetrack_uav.yaml`：高分阈值 0.5、低分阈值 0.1、新轨迹阈值 0.6、轨迹缓冲 30 帧、匹配阈值 0.8，并开启 `fuse_score`。低分框不会直接丢弃，而是用于将短时遮挡或漏检的目标重新关联到已有轨迹。

目前已在 7 个 VisDrone MOT 序列上完成跟踪验证，输出保存在 `runs/detect/track_uav...`。跟踪结果仅经过可视化检查，尚未计算 MOTA、IDF1 等定量指标，相应评估脚本尚未实现。

## 关键设计

1. **以 960 输入处理小目标。** 航拍目标在 640 输入下往往仅余十余像素，提升至 960 后，小目标召回更为关键。该选择对应 exp-3 的精度提升，同时提高了训练与推理成本。
2. **保留 640 轻量基线。** exp-2 并非失败配置，而是部署侧的下界：6.5 MB 权重更适合边缘设备，并为精度与体积之间的取舍提供可量化参照。
3. **ByteTrack 的低分框回收。** 无人机画面中，目标常被建筑、树木或其他目标短时遮挡。仅使用高分框会使轨迹频繁中断，低分框的二次匹配可减少此类 ID 切换。
4. **导出链路完整。** `export_engine.py` 支持 ONNX、TensorRT engine、OpenVINO 与 TorchScript，参数包含 FP16 与 INT8；INT8 需要校准数据。机载端 `run_uav.py` 默认加载 ONNX，目标帧率为 30 FPS，面向 Jetson / RK3588 一类平台。
5. **演示程序中的自适应实验。** `run_demo.py` 提供自适应分辨率、自适应置信度、切片显示与 ReID 开关：目标数量较多时切换至 960，较少时回到 640；置信度阈值按目标密度在 0.35 / 0.25 / 0.15 之间调整；目标密集时显示 2×2 切片框；ReID 对丢失轨迹的 ROI 做二次检测尝试。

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

检测链路是本项目中完成度最高的部分：数据转换、训练、评估、跟踪与导出均有独立脚本，指标与权重能够对应。

以下边界需要明确说明：

- **尚未进行 MOT 定量评估。** 跟踪仅验证了流程可运行，未计算 MOTA / IDF1，也未与 SORT、BoT-SORT 进行对比。
- **缺少统一的 FPS 基准。** README 提到推理速度较快，但项目未保留标准化的延迟记录，因此此处不给出具体帧率。
- **缺少严格消融。** exp-2 与 exp-3 同时改变了模型、输入尺寸与 batch，增益无法拆分为单变量贡献。
- **演示程序中的自适应功能仍为原型。** `--adaptive` 与 `--track` 在当前主循环中为互斥分支，不能同时启用；SAHI 目前仅绘制切片框，尚未对每个切片完成推理与融合；ReID 仅记录丢失轨迹的 ID，ROI 二次检测尚未闭环。
- **机载端尚未进行飞行验证。** `run_uav.py` 是面向 Jetson / RK3588 的推理原型，尚未经过实际飞行验证。

上述限制不影响检测与跟踪主链路的可复现性，但仍是后续工程化需要补齐的部分。

## 复盘

数据转换、训练、评估、跟踪与导出均有独立脚本，可以重复执行。精度版本与轻量版本均予以保留，比较模型时除 mAP 外，也可对照权重体积。

后续工作顺序较为明确：首先补充 MOT 评估，使跟踪结果具备可比较的定量指标；其次完成 SAHI 的切片推理与 NMS / WBF 融合；ReID 需要使用真正的外观嵌入，而不是仅保存轨迹 ID；最后补充 RTX 4070 与 Jetson 上的 FPS / 延迟基准，为机载部署给出可核对的运行边界。

航拍小目标首先受分辨率限制。将输入由 640 提升至 960 后，mAP 上升，模型体积、训练时间与推理延迟也随之增加。报告结果时需要固定权重、轮次与评估口径，否则同一组实验可以得到多个不一致的数字。
