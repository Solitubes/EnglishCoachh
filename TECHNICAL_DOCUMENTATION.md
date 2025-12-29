# 英语发音教练 - 技术说明文档

## 📋 目录

1. [项目概述](#项目概述)
2. [系统架构](#系统架构)
3. [技术栈](#技术栈)
4. [核心功能实现](#核心功能实现)
5. [API接口文档](#api接口文档)
6. [前端架构](#前端架构)
7. [数据流设计](#数据流设计)
8. [部署说明](#部署说明)

---

## 项目概述

### 项目简介

英语发音教练（English Pronunciation Coach）是一个基于AI的智能英语发音评估与练习平台。系统使用OpenAI Whisper模型进行语音识别，提供三种练习模式：示例朗读、跟读矫正和对话练习。

### 核心特性

- **智能语音识别**：基于Whisper模型的高精度英语语音转文字
- **多维度评估**：单词准确率、字符匹配率、识别置信度综合评分
- **个性化反馈**：根据用户水平（初级/中级/高级）提供针对性建议
- **多种TTS引擎**：支持浏览器TTS、在线Edge TTS和离线Piper TTS
- **本地数据存储**：练习记录、聊天历史等数据保存在浏览器本地
- **响应式设计**：适配桌面和移动设备

---

## 系统架构

### 整体架构

系统采用前后端分离的架构设计：

```
┌─────────────────┐
│   浏览器客户端   │
│  (HTML/CSS/JS)  │
└────────┬────────┘
         │ HTTP/HTTPS
         │ JSON API
┌────────▼────────┐
│   Flask 后端     │
│  (Python 3.9+)  │
└────────┬────────┘
         │
    ┌────┴────┐
    │         │
┌───▼───┐ ┌──▼────┐
│Whisper│ │EdgeTTS│
│ Model │ │ Piper │
└───────┘ └───────┘
```

### 模块划分

**后端模块：**
- 路由处理（Flask Routes）
- 语音识别（Whisper Integration）
- 音频处理（FFmpeg + Librosa）
- TTS合成（Edge TTS / Piper TTS）
- 评估算法（评分计算、反馈生成）

**前端模块：**
- UI界面（HTML/CSS）
- 交互逻辑（JavaScript）
- 音频录制（MediaRecorder API）
- 数据持久化（LocalStorage）
- 实时反馈（DOM操作）

---

## 技术栈

### 后端技术

**核心框架：**
- **Flask 2.3.3**：轻量级Web框架，提供RESTful API服务
- **Python 3.9+**：主要编程语言

**AI模型与语音处理：**
- **OpenAI Whisper (20231117)**：语音识别模型，支持多语言，本系统使用tiny/base模型
- **Librosa 0.10.1**：音频特征提取和处理库
- **NumPy 1.24.3**：数值计算和数组操作
- **SoundFile 0.12.1**：音频文件读写支持

**TTS引擎：**
- **Edge TTS 6.1.10**：在线文本转语音服务，支持多种神经语音
- **Piper TTS**：离线文本转语音引擎（可选）

**音频处理工具：**
- **FFmpeg**：音频格式转换和处理（系统级依赖）

### 前端技术

**核心：**
- **原生JavaScript (ES6+)**：无框架依赖，轻量高效
- **HTML5**：语义化标记
- **CSS3**：现代样式，包括渐变、动画、响应式设计

**浏览器API：**
- **MediaRecorder API**：音频录制
- **Web Speech API (SpeechSynthesis)**：浏览器内置TTS
- **LocalStorage API**：本地数据持久化
- **Fetch API**：HTTP请求

### 开发工具

- **Git**：版本控制
- **FFmpeg**：音频处理（需单独安装）

---

## 核心功能实现

### 1. 语音识别流程

**处理步骤：**

1. **音频接收**：前端通过MediaRecorder录制音频，格式为WebM/Opus
2. **文件上传**：使用FormData将音频文件POST到`/api/evaluate`
3. **格式转换**：使用FFmpeg将WebM转换为16kHz单声道WAV格式
4. **语音识别**：Whisper模型转写音频为文本
5. **结果返回**：返回识别文本、分段信息、置信度等

**关键代码位置：**
- `app.py`：`evaluate_pronunciation()` 函数
- `app.py`：`convert_to_wav()` 函数

### 2. 发音评估算法

**评分维度：**

- **单词准确率**：识别单词与参考单词的交集比例
- **字符匹配率**：逐字符对比的匹配度
- **识别置信度**：Whisper模型返回的置信度分数
- **音频质量**：时长、能量、过零率等特征

**综合评分公式：**
```python
score = (word_accuracy * 0.5 + 
         char_match * 0.3 + 
         confidence * 0.2) * 100
```

**时长调整：**
- 录音 < 1秒：评分 × 0.7（太短）
- 录音 > 10秒：评分 × 0.9（可能过长）

**关键代码位置：**
- `app.py`：`calculate_overall_score()` 函数
- `app.py`：`calculate_char_match()` 函数

### 3. 个性化反馈生成

**反馈策略：**

根据单词准确率分级：
- ≥ 90%：优秀，鼓励保持
- 70-89%：良好，大部分准确
- 50-69%：一般，需要改进
- < 50%：需加强基础练习

根据用户水平调整：
- **初级**：建议多听多模仿，注意单词发音
- **中级**：提高语速和流利度
- **高级**：注意语音语调，表达更自然

**关键代码位置：**
- `app.py`：`generate_feedback()` 函数

---

## API接口文档

### 基础信息

- **Base URL**：`http://localhost:5000`
- **数据格式**：JSON
- **字符编码**：UTF-8

### 1. 获取练习情景

**接口：** `GET /api/scenarios`

**响应示例：**
```json
[
  {
    "id": 1,
    "name": "基础问候",
    "text": "Hello, how are you today?",
    "difficulty": "easy",
    "translation": "你好，今天怎么样？"
  }
]
```

### 2. 发音评估

**接口：** `POST /api/evaluate`

**请求格式：** `multipart/form-data`

**参数：**
- `audio` (file)：音频文件（WebM格式，最大5MB）
- `text` (string)：参考文本
- `level` (string)：用户水平（beginner/intermediate/advanced）

**响应示例：**
```json
{
  "success": true,
  "recognized_text": "Hello, how are you today?",
  "reference_text": "Hello, how are you today?",
  "word_accuracy": 95.5,
  "char_match_rate": 98.2,
  "confidence": 92.3,
  "overall_score": 95.0,
  "feedback": ["🎉 发音非常准确！..."],
  "audio_duration": 3.5,
  "level": "beginner",
  "segments": [
    {
      "start": 0.0,
      "end": 1.2,
      "text": "Hello, how"
    }
  ]
}
```

### 3. 对话练习

**接口：** `POST /api/converse`

**请求格式：** `multipart/form-data`

**参数：**
- `audio` (file)：音频文件
- `level` (string)：用户水平
- `topic` (string, 可选)：话题引导

**响应示例：**
```json
{
  "success": true,
  "user_text": "Hello, how are you?",
  "transcription": "Hello, how are you?",
  "user_segments": [...],
  "system_reply": "Hello! How are you today?",
  "feedback": [...]
}
```

### 4. 在线TTS

**接口：** `POST /api/tts`

**请求格式：** `application/json`

**参数：**
```json
{
  "text": "Hello, world!",
  "voice": "en-US-JennyNeural",
  "rate": 1.0,
  "pitch": 1.0
}
```

**响应：** MP3音频文件（`audio/mpeg`）

### 5. 离线TTS

**接口：** `POST /api/tts_offline`

**请求格式：** `application/json`

**参数：**
```json
{
  "text": "Hello, world!"
}
```

**响应：** WAV音频文件（`audio/wav`）

**环境变量：**
- `PIPER_BIN`：Piper可执行文件路径
- `PIPER_MODEL_PATH`：Piper模型文件路径

### 6. 获取可用语音列表

**接口：** `GET /api/voices`

**响应示例：**
```json
[
  {
    "name": "en-US-JennyNeural",
    "lang": "en-US",
    "desc": "Female, natural"
  }
]
```

---

## 前端架构

### 文件结构

```
static/
├── css/
│   └── style.css      # 样式文件（响应式设计）
└── js/
    └── script.js      # 核心逻辑（EnglishCoach类）

templates/
└── index.html         # HTML模板
```

### 核心类：EnglishCoach

**主要属性：**
- `mode`：当前模式（read/shadow/dialog）
- `currentScenario`：当前选择的文本
- `mediaRecorder`：音频录制器
- `audioStream`：音频流
- `ttsCache`：TTS缓存
- `scenariosCache`：情景数据缓存

**主要方法：**
- `init()`：初始化应用
- `onModeChanged()`：模式切换处理
- `startRecording()`：开始录音
- `stopRecording()`：停止录音
- `processRecording()`：处理录音并评估
- `playBrowserTTS()`：浏览器TTS播放
- `playOnlineTTS()`：在线TTS播放
- `playOfflineTTS()`：离线TTS播放

### 数据持久化

**LocalStorage键名：**
- `englishCoach_chatHistory`：聊天历史
- `englishCoach_practiceHistory`：练习记录
- `englishCoach_cache_scenarios`：情景数据缓存
- `englishCoach_cache_tts_*`：TTS音频缓存
- `englishCoach_errorLogs`：错误日志

**缓存策略：**
- 情景数据：24小时过期
- TTS音频：永久缓存（可手动清除）
- 练习记录：永久保存（用户手动清除）

### UI组件

**主要组件：**
- 模式切换标签（Mode Tabs）
- 情景选择网格（Scenario Grid）
- 文本显示区域（Text Display）
- 录音控制按钮（Recording Controls）
- 评估结果展示（Result Section）
- 侧边辅助卡片（Side Cards）

**侧边卡片功能：**
- 发音小贴士（Pronunciation Tips）
- 今日练习进度（Daily Progress）
- 重点单词/短语（Key Words/Phrases）

---

## 数据流设计

### 发音评估流程

```
用户录音
  ↓
MediaRecorder录制 (WebM格式)
  ↓
FormData上传到 /api/evaluate
  ↓
FFmpeg转码 (16kHz WAV)
  ↓
Whisper识别
  ↓
评分计算
  ↓
反馈生成
  ↓
JSON响应返回前端
  ↓
结果展示 + 保存到LocalStorage
```

### TTS播放流程

```
用户点击播放
  ↓
检查缓存
  ↓ (缓存未命中)
选择TTS引擎
  ├─ 浏览器TTS → SpeechSynthesis API
  ├─ 在线TTS → /api/tts → Edge TTS
  └─ 离线TTS → /api/tts_offline → Piper
  ↓
播放音频 + 缓存结果
```

### 对话练习流程

```
用户录音
  ↓
上传到 /api/converse
  ↓
Whisper识别用户话语
  ↓
关键词匹配生成回复
  ↓
返回用户文本 + 系统回复
  ↓
前端TTS播放系统回复
  ↓
保存到聊天历史
```

---

## 部署说明

### 环境要求

**系统要求：**
- Python 3.9+
- FFmpeg（需单独安装）
- 至少2GB可用内存
- 网络连接（首次运行需下载模型）

**Python依赖：**
```bash
pip install -r requirements.txt
```

### 安装步骤

1. **安装FFmpeg**

   Windows (Chocolatey):
   ```bash
   choco install ffmpeg
   ```

   macOS (Homebrew):
   ```bash
   brew install ffmpeg
   ```

   Linux (Ubuntu/Debian):
   ```bash
   sudo apt-get update
   sudo apt-get install ffmpeg
   ```

2. **安装Python依赖**
   ```bash
   pip install -r requirements.txt
   ```

3. **（可选）配置Piper TTS**
   - 下载Piper可执行文件
   - 下载英文音色模型
   - 设置环境变量：
     ```bash
     export PIPER_BIN=/path/to/piper
     export PIPER_MODEL_PATH=/path/to/model.onnx
     ```

### 启动应用

```bash
python app.py
```

应用将在 `http://localhost:5000` 启动。

### 配置说明

**Flask配置：**
- `MAX_CONTENT_LENGTH = 5MB`：最大文件大小
- `SEND_FILE_MAX_AGE_DEFAULT = 0`：禁用缓存

**Whisper模型：**
- 默认使用 `tiny` 模型（速度快）
- 可在 `load_models()` 中修改为 `base/small/medium/large`

**音频处理限制：**
- 最大文件大小：5MB
- 最大时长：30秒
- 采样率：16000 Hz
- 声道：单声道

### 性能优化

**已实现的优化：**
- 使用tiny模型加速识别
- 限制音频时长为30秒
- TTS音频缓存机制
- 情景数据缓存（24小时）
- 异步处理避免阻塞

**建议的优化：**
- 使用GPU加速Whisper（如可用）
- 实现音频压缩上传
- 添加CDN加速静态资源
- 使用WebSocket实现实时通信

---

## 错误处理

### 后端错误处理

**HTTP错误码：**
- `400`：请求参数错误
- `413`：文件过大
- `500`：服务器内部错误
- `503`：模型未加载

### 前端错误处理

**错误提示机制：**
- `showError()`：显示用户友好的错误信息
- `logError()`：记录错误到LocalStorage
- 网络错误自动重试机制
- 超时处理（180秒）

---

## 安全考虑

### 数据安全

- **本地存储**：所有用户数据保存在浏览器本地，不上传服务器
- **临时文件**：服务器端自动清理临时音频文件
- **文件大小限制**：防止恶意上传大文件

### 隐私保护

- 音频文件仅在处理时临时存储
- 处理完成后立即删除临时文件
- 不记录用户个人信息

---

## 扩展性

### 可扩展功能

1. **多语言支持**：修改Whisper语言参数
2. **更多TTS引擎**：集成其他TTS服务
3. **用户账户系统**：添加登录和数据同步
4. **云端存储**：练习记录云端备份
5. **实时评估**：使用WebSocket实现实时反馈

### 性能扩展

- 使用Redis缓存常用数据
- 使用消息队列处理音频任务
- 负载均衡部署多个实例
- 使用CDN加速静态资源

---

**文档版本：** v1.0  
**最后更新：** 2024年  
**维护者：** AI Assistant


