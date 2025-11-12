---
# 详细文档见https://modelscope.cn/docs/%E5%88%9B%E7%A9%BA%E9%97%B4%E5%8D%A1%E7%89%87
domain: #领域：cv/nlp/audio/multi-modal/AutoML
# - cv
tags: #自定义标签
-
datasets: #关联数据集
  evaluation:
  #- iic/ICDAR13_HCTR_Dataset
  test:
  #- iic/MTWI
  train:
  #- iic/SIBR
models: #关联模型
#- iic/ofa_ocr-recognition_general_base_zh

## 启动文件(若SDK为Gradio/Streamlit，默认为app.py, 若为Static HTML, 默认为index.html)
# deployspec:
#   entry_file: app.py
license: Apache License 2.0
---
#### Clone with HTTP
```bash
 git clone https://www.modelscope.cn/studios/Solitube/EnglishPronunciationCoach.git
```

# 🎯 英语发音教练 - English Pronunciation Coach

<div align="center">

![Version](https://img.shields.io/badge/version-2.0-blue.svg)
![Python](https://img.shields.io/badge/python-3.9+-green.svg)
![License](https://img.shields.io/badge/license-MIT-orange.svg)

**一个轻量级、智能化的AI英语发音评估与练习工具**

专为英语学习者设计，提供专业的发音评估、实时反馈和对话练习功能

[功能特点](#-功能特点) • [快速开始](#-快速开始) • [使用指南](#-使用指南) • [技术栈](#-技术栈)

</div>

---

## ✨ 功能特点

### 🎧 示例朗读模式
- **标准发音示范**：选择练习文本，聆听标准英语发音
- **同步字幕显示**：实时显示朗读内容，帮助理解
- **多种TTS引擎**：支持浏览器TTS、在线Edge TTS和离线Piper TTS
- **自定义文本**：支持输入或上传文本文件进行练习

### 🗣️ 跟读矫正模式
- **智能发音评估**：基于OpenAI Whisper模型进行高精度语音识别
- **多维度评分**：
  - 单词准确率
  - 字符匹配率
  - 识别置信度
  - 录音时长统计
- **个性化反馈**：根据英语水平（初级/中级/高级）提供针对性建议
- **录音回放**：支持回放录音并显示同步字幕
- **文本对比**：显示您的发音与参考文本的对比

### 💬 对话练习模式
- **智能对话系统**：与AI进行自然英语对话
- **实时语音识别**：快速识别您的英语表达
- **上下文理解**：AI理解对话上下文，提供合理回复
- **聊天式界面**：类似聊天软件的友好交互体验
- **离线运行**：完全离线，保护隐私

### 🎨 界面设计
- **现代化UI**：简洁美观的渐变设计和流畅动画
- **响应式布局**：完美适配桌面和移动设备
- **实时反馈**：优雅的加载动画和错误提示
- **模式切换**：流畅的模式切换体验

---

## 🚀 快速开始

### 环境要求

- Python 3.9 或更高版本
- Windows / macOS / Linux
- 至少 2GB 可用内存
- 网络连接（首次运行需要下载模型）

### 安装步骤

1. **克隆或下载项目**
   ```bash
   git clone <repository-url>
   cd EnglishCoach
   ```

2. **安装Python依赖**
   ```bash
   pip install -r requirements.txt
   ```

3. **安装 FFmpeg**（用于音频处理）

   **Windows (使用 Chocolatey):**
   ```bash
   choco install ffmpeg
   ```

   **macOS (使用 Homebrew):**
   ```bash
   brew install ffmpeg
   ```

   **Linux (Ubuntu/Debian):**
   ```bash
   sudo apt-get update
   sudo apt-get install ffmpeg
   ```

   或从 [FFmpeg官网](https://ffmpeg.org/download.html) 下载并添加到 PATH

4. **运行应用**
   ```bash
   python app.py
   ```

5. **打开浏览器**
   访问 `http://localhost:5000`

---

## 📖 使用指南

### 示例朗读模式

1. 选择"示例朗读"模式
2. 从情景卡片中选择练习文本，或使用自定义文本
3. 点击"播放示例"按钮
4. 聆听标准发音，观察同步字幕

**适用场景**：
- 学习标准发音
- 理解文本内容
- 听力练习

### 跟读矫正模式

1. 选择"跟读矫正"模式
2. 选择或输入要练习的文本
3. 选择您的英语水平（初级/中级/高级）
4. 点击"开始录音"按钮
5. 朗读文本内容
6. 点击"停止录音"查看评估结果

**评估结果包括**：
- 综合评分（0-100分）
- 单词准确率
- 字符匹配率
- 识别置信度
- 详细反馈建议
- 文本对比

**适用场景**：
- 发音准确性练习
- 口语能力评估
- 发音问题诊断

### 对话练习模式

1. 选择"对话练习"模式
2. 点击"开始录音"按钮
3. 用英语说一句话
4. 系统识别后，AI会回复
5. 继续对话练习

**适用场景**：
- 日常对话练习
- 口语流利度提升
- 英语思维训练

---

## 🛠️ 技术栈

### 后端技术
- **Flask 2.3.3** - 轻量级Web框架
- **OpenAI Whisper** - 高精度语音识别模型
- **Librosa** - 音频特征提取和处理
- **NumPy** - 数值计算
- **Edge TTS** - 在线文本转语音
- **Piper TTS** - 离线文本转语音（可选）

### 前端技术
- **原生JavaScript** - 无框架依赖，轻量高效
- **现代CSS3** - 渐变、动画、响应式设计
- **Web Speech API** - 浏览器TTS功能
- **MediaRecorder API** - 音频录制

### 音频处理
- **FFmpeg** - 音频格式转换和处理
- **WebM/Opus** - 浏览器录音格式
- **WAV** - 模型处理格式

---

## 📁 项目结构

```
EnglishCoach/
├── app.py                 # Flask应用主文件
├── requirements.txt       # Python依赖
├── README.md              # 项目文档
├── templates/
│   └── index.html        # 前端HTML模板
├── static/
│   ├── css/
│   │   └── style.css     # 样式文件
│   └── js/
│       └── script.js     # 前端逻辑
├── models/
│   └── piper/            # Piper TTS模型（可选）
└── piper_bin/            # Piper可执行文件（可选）
```

---

## ⚙️ 配置说明

### Whisper模型选择

在 `app.py` 中可以调整使用的Whisper模型：

```python
# 可选模型：tiny, base, small, medium, large
# tiny: 最快，准确度稍低
# base: 平衡速度和准确度（推荐）
# small/medium/large: 更准确但更慢
model = whisper.load_model("tiny", device="cpu")
```

### 音频处理限制

- 最大文件大小：5MB
- 最大处理时长：30秒
- 采样率：16000 Hz

### 离线TTS（Piper）

Piper TTS 为可选功能，提供完全离线的文本转语音：

1. 下载Piper可执行文件
2. 下载英文音色模型
3. 设置环境变量 `PIPER_BIN` 和 `PIPER_MODEL_PATH`

详细安装说明请参考项目中的安装脚本。

---

## 🎯 使用技巧

### 获得最佳评估效果

1. **安静环境**：在安静的环境中录音，减少背景噪音
2. **清晰发音**：说话清晰，语速适中
3. **适当距离**：麦克风距离适中（约20-30cm）
4. **完整录音**：确保完整朗读文本内容

### 提高对话质量

1. **明确表达**：用简单清晰的句子表达
2. **自然语速**：保持自然的说话节奏
3. **完整句子**：尽量说完整的句子而非单词

---

## 🔧 故障排除

### 常见问题

**Q: 录音后显示"评估失败"**
- 检查网络连接
- 确认FFmpeg已正确安装
- 查看浏览器控制台错误信息

**Q: 无法播放示例音频**
- 检查浏览器是否支持Web Speech API
- 尝试使用Chrome或Edge浏览器
- 检查浏览器音频权限设置

**Q: 模型加载很慢**
- 首次运行需要下载模型，请耐心等待
- 确保网络连接稳定
- 可以预先下载模型文件

**Q: 录音时间过长导致超时**
- 建议录音时长控制在10-20秒
- 可以分段练习较长的文本

---

## 📝 更新日志

### v2.0 (当前版本)
- ✨ 全新现代化UI设计
- 🎨 优化用户体验和界面布局
- 🗣️ 改进对话模式交互
- 📱 增强移动端适配
- 🐛 修复多个已知问题

### v1.0
- 🎉 初始版本发布
- 基础发音评估功能
- 三种练习模式
- 离线TTS支持

---

## 🤝 贡献

欢迎提交Issue和Pull Request！

---

## 📄 许可证

MIT License

---

## 🙏 致谢

- [OpenAI Whisper](https://github.com/openai/whisper) - 语音识别模型
- [Piper TTS](https://github.com/rhasspy/piper) - 离线TTS引擎
- [Edge TTS](https://github.com/rany2/edge-tts) - 在线TTS服务

---

<div align="center">

**Made with ❤️ for English Learners**

如有问题或建议，欢迎提交Issue！

</div>
