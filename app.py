# english-coach/app.py
from flask import Flask, render_template, request, jsonify, send_file
import whisper
import librosa
import numpy as np
import os
import subprocess
import tempfile
import json
import asyncio
import uuid
import shutil

app = Flask(__name__)

# 配置
app.config['MAX_CONTENT_LENGTH'] = 5 * 1024 * 1024  # 5MB 最大文件大小（降低以加速处理）
app.config['SEND_FILE_MAX_AGE_DEFAULT'] = 0  # 禁用缓存

# 全局变量
model = None

def load_models():
    """加载AI模型"""
    global model
    print("正在加载Whisper模型...")
    # 使用 tiny 模型以加速处理（如果 base 太慢）
    # 可以根据需要切换：tiny < small < base < medium < large
    # tiny 最快但准确度稍低，base 平衡速度和准确度
    try:
        model = whisper.load_model("tiny", device="cpu")  # 明确指定CPU
        print("模型加载完成 (tiny模型，优化速度)")
    except Exception as e:
        print(f"加载tiny模型失败，尝试base模型: {e}")
        model = whisper.load_model("base", device="cpu")
        print("模型加载完成 (base模型)")

@app.route('/')
def index():
    """渲染主页面"""
    return render_template('index.html')

@app.route('/favicon.ico')
def favicon():
    """返回favicon，避免404错误"""
    return '', 204  # No Content

@app.route('/api/scenarios')
def get_scenarios():
    """获取练习情景列表"""
    scenarios = [
        {
            'id': 1,
            'name': '基础问候',
            'text': 'Hello, how are you today?',
            'difficulty': 'easy',
            'translation': '你好，今天怎么样？'
        },
        {
            'id': 2,
            'name': '自我介绍',
            'text': 'My name is Li Ming, I am from China.',
            'difficulty': 'easy',
            'translation': '我叫李明，我来自中国。'
        },
        {
            'id': 3,
            'name': '日常对话',
            'text': 'What time is it? I need to go to school now.',
            'difficulty': 'medium',
            'translation': '几点了？我现在需要去学校。'
        },
        {
            'id': 4,
            'name': '餐厅点餐',
            'text': 'I would like to order a hamburger and a cup of coffee.',
            'difficulty': 'medium',
            'translation': '我想要点一个汉堡和一杯咖啡。'
        },
        {
            'id': 5,
            'name': '问路',
            'text': 'Excuse me, where is the nearest post office?',
            'difficulty': 'medium',
            'translation': '打扰一下，最近的邮局在哪里？'
        }
    ]
    return jsonify(scenarios)

@app.route('/api/evaluate', methods=['POST'])
def evaluate_pronunciation():
    """评估发音API"""
    raw_file = None
    wav_path = None
    try:
        print("收到评估请求")
        if 'audio' not in request.files:
            print("错误: 没有上传音频文件")
            return jsonify({'success': False, 'error': '没有上传音频文件'}), 400
        
        audio_file = request.files['audio']
        reference_text = request.form.get('text', '')
        student_level = request.form.get('level', 'beginner')
        
        print(f"参考文本长度: {len(reference_text)}, 学生水平: {student_level}")
        
        if not reference_text:
            print("错误: 没有提供参考文本")
            return jsonify({'success': False, 'error': '没有提供参考文本'}), 400
        
        # 检查文件大小（更安全的方式）
        try:
            audio_file.seek(0, os.SEEK_END)
            file_size = audio_file.tell()
            audio_file.seek(0)
            print(f"音频文件大小: {file_size} 字节 ({file_size / 1024 / 1024:.2f} MB)")
            if file_size > 5 * 1024 * 1024:  # 5MB
                print(f"错误: 文件过大 ({file_size / 1024 / 1024:.2f} MB)")
                return jsonify({'success': False, 'error': '音频文件过大，请限制在5MB以内（建议录音时长不超过30秒）'}), 400
            if file_size == 0:
                print("错误: 文件为空")
                return jsonify({'success': False, 'error': '音频文件为空'}), 400
        except Exception as size_error:
            print(f"检查文件大小失败: {size_error}")
            # 继续处理，让后续步骤处理错误
        
        # 保存原始上传临时文件（可能是webm/opus）
        print("保存音频文件...")
        raw_file = tempfile.NamedTemporaryFile(delete=False, suffix='.webm')
        try:
            audio_file.save(raw_file.name)
            raw_file.close()
            print(f"音频文件已保存到: {raw_file.name}")
            
            # 统一转码为 wav 16k 单声道，便于 librosa 与 whisper 稳定处理
            print("开始转码音频...")
            wav_path = convert_to_wav(raw_file.name)
            print(f"转码完成: {wav_path}")
            
            # 检查模型是否已加载
            if model is None:
                return jsonify({'success': False, 'error': '模型未加载，请稍后重试'}), 503
            
            # 检查音频长度（限制在30秒以内，避免处理时间过长）
            import librosa
            try:
                print("检查音频长度...")
                y, sr = librosa.load(wav_path, sr=16000, duration=30.0)  # 只加载前30秒
                audio_duration = len(y) / sr
                print(f"音频时长: {audio_duration:.2f} 秒")
                if audio_duration > 30:
                    print(f"错误: 音频过长 ({audio_duration:.2f} 秒)")
                    return jsonify({'success': False, 'error': '音频过长，请限制在30秒以内'}), 400
            except Exception as e:
                print(f"音频长度检查失败: {e}")
                import traceback
                traceback.print_exc()
                # 继续处理，让whisper尝试
            
            # 语音识别（优化参数以加速处理）
            import time
            start_time = time.time()
            print(f"开始转写音频: {wav_path}")
            result = model.transcribe(
                wav_path,
                language="en",  # 指定语言可加速
                fp16=False,  # CPU上使用FP32
                verbose=False,  # 减少输出
                condition_on_previous_text=False  # 不依赖前文，可加速
            )
            transcribe_time = time.time() - start_time
            print(f"转写完成，耗时: {transcribe_time:.2f}秒")
            recognized_text = result["text"].strip()
            reference_lower = reference_text.lower()
            recognized_lower = recognized_text.lower()
            
            # 计算单词准确率
            recognized_words = set(recognized_lower.split())
            reference_words = set(reference_lower.split())
            correct_words = recognized_words.intersection(reference_words)
            word_accuracy = len(correct_words) / len(reference_words) if reference_words else 0
            
            # 计算字符匹配率
            char_match = calculate_char_match(reference_lower, recognized_lower)
            
            # 提取音频特征
            audio_features = extract_audio_features(wav_path)
            
            # 综合评分
            confidence = 0.5
            try:
                if result.get("segments"):
                    # 部分whisper版本不包含confidence，做稳健回退
                    first_seg = result["segments"][0]
                    confidence = float(first_seg.get("confidence", confidence))
            except Exception:
                confidence = 0.5
            overall_score = calculate_overall_score(word_accuracy, char_match, confidence, audio_features)
            
            # 生成反馈
            feedback = generate_feedback(word_accuracy, char_match, recognized_text, reference_text, student_level)
            
            print("生成响应数据...")
            response_data = {
                'success': True,
                'recognized_text': recognized_text,
                'reference_text': reference_text,
                'word_accuracy': round(word_accuracy * 100, 1),
                'char_match_rate': round(char_match * 100, 1),
                'confidence': round(confidence * 100, 1),
                'overall_score': round(overall_score, 1),
                'feedback': feedback,
                'audio_duration': audio_features.get('duration', 0),
                'level': student_level,
                # 返回分段用于前端同步字幕（start/end单位秒，text为该段文本）
                'segments': [
                    {
                        'start': float(seg.get('start', 0.0)),
                        'end': float(seg.get('end', 0.0)),
                        'text': seg.get('text', '').strip()
                    } for seg in (result.get('segments') or [])
                ]
            }
            
            print("评估完成，返回结果")
            return jsonify(response_data)
            
        finally:
            # 清理临时文件
            try:
                if raw_file and os.path.exists(raw_file.name):
                    os.unlink(raw_file.name)
                if wav_path and os.path.exists(wav_path):
                    os.unlink(wav_path)
            except Exception as cleanup_error:
                print(f"清理临时文件失败: {cleanup_error}")
        
    except Exception as e:
        import traceback
        error_msg = str(e)
        print(f"评估发音错误: {error_msg}")
        print("详细错误信息:")
        traceback.print_exc()
        # 确保返回响应，避免连接重置
        try:
            return jsonify({'success': False, 'error': f'评估失败: {error_msg}'}), 500
        except Exception as response_error:
            print(f"返回响应时出错: {response_error}")
            # 如果jsonify也失败，至少打印错误
            return f"评估失败: {error_msg}", 500

def convert_to_wav(input_path):
    """使用ffmpeg将任意音频转为16k单声道wav，返回输出路径"""
    print(f"转码音频: {input_path}")
    # 检查输入文件是否存在
    if not os.path.exists(input_path):
        raise Exception(f"输入文件不存在: {input_path}")
    if os.path.getsize(input_path) == 0:
        raise Exception(f"输入文件为空: {input_path}")
    
    # 创建输出临时文件（使用更安全的方式，避免 Windows 上的文件描述符问题）
    try:
        import uuid
        temp_dir = tempfile.gettempdir()
        out_path = os.path.join(temp_dir, f"wav_{uuid.uuid4().hex}.wav")
        print(f"创建输出文件: {out_path}")
    except Exception as e:
        print(f"创建输出临时文件失败: {e}")
        import traceback
        traceback.print_exc()
        raise Exception(f"创建输出文件失败: {e}")
    cmd = [
        'ffmpeg', '-y', '-i', input_path,
        '-ac', '1', '-ar', '16000',
        out_path
    ]
    try:
        # 添加超时设置（30秒）
        print(f"执行ffmpeg命令: {' '.join(cmd)}")
        print(f"输入文件: {input_path} (存在: {os.path.exists(input_path)}, 大小: {os.path.getsize(input_path) if os.path.exists(input_path) else 0} 字节)")
        print(f"输出文件: {out_path}")
        # 在 Windows 上，不使用 text=True，直接使用字节模式，避免编码问题
        result = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, check=True, timeout=30)
        if not os.path.exists(out_path) or os.path.getsize(out_path) == 0:
            raise Exception("转码后的文件不存在或为空")
        print(f"转码成功: {out_path} ({os.path.getsize(out_path)} 字节)")
        return out_path
    except subprocess.TimeoutExpired:
        print("转码超时")
        if os.path.exists(out_path):
            try:
                os.unlink(out_path)
            except:
                pass
        raise Exception("音频转码超时，请尝试较短的录音")
    except subprocess.CalledProcessError as e:
        # 解码 stderr，处理可能的编码问题
        try:
            error_output = e.stderr.decode('utf-8', errors='ignore') if e.stderr else str(e)
        except:
            error_output = str(e)
        print(f"ffmpeg转码失败: {error_output}")
        if os.path.exists(out_path):
            try:
                os.unlink(out_path)
            except:
                pass
        # 如果转码失败，尝试直接返回原路径（让whisper尝试解码）
        print("尝试使用原文件...")
        return input_path
    except Exception as e:
        # 如果转码失败，直接返回原路径（让whisper尝试解码），但librosa可能失败
        print(f"转码过程出错: {e}")
        import traceback
        traceback.print_exc()
        if os.path.exists(out_path):
            try:
                os.unlink(out_path)
            except:
                pass
        return input_path

@app.route('/api/converse', methods=['POST'])
def converse():
    """简易离线对话：转写用户语音，基于关键词生成回复与建议，并返回对话字幕"""
    raw_file_path = None
    wav_path = None
    try:
        print("收到对话请求")
        if 'audio' not in request.files:
            print("错误: 没有上传音频文件")
            return jsonify({'success': False, 'error': '没有上传音频文件'}), 400
        
        audio_file = request.files['audio']
        level = request.form.get('level', 'beginner')
        topic = request.form.get('topic', '')  # 可选：话题引导
        
        # 检查文件大小（更安全的方式）
        try:
            audio_file.seek(0, os.SEEK_END)
            file_size = audio_file.tell()
            audio_file.seek(0)
            print(f"音频文件大小: {file_size} 字节 ({file_size / 1024 / 1024:.2f} MB)")
            if file_size > 5 * 1024 * 1024:  # 5MB
                print(f"错误: 文件过大 ({file_size / 1024 / 1024:.2f} MB)")
                return jsonify({'success': False, 'error': '音频文件过大，请限制在5MB以内（建议录音时长不超过30秒）'}), 400
            if file_size == 0:
                print("错误: 文件为空")
                return jsonify({'success': False, 'error': '音频文件为空'}), 400
        except Exception as size_error:
            print(f"检查文件大小失败: {size_error}")
            # 继续处理，让后续步骤处理错误
        
        # 使用与 evaluate_pronunciation 相同的方式保存文件（已验证可用）
        print("保存音频文件...")
        raw_file = None
        raw_file_path = None
        try:
            # 使用 NamedTemporaryFile，与 evaluate_pronunciation 保持一致
            raw_file = tempfile.NamedTemporaryFile(delete=False, suffix='.webm')
            try:
                audio_file.save(raw_file.name)
                raw_file.close()
                raw_file_path = raw_file.name
                print(f"音频文件已保存到: {raw_file_path}")
            except Exception as save_error:
                print(f"保存文件失败: {save_error}")
                import traceback
                traceback.print_exc()
                if raw_file:
                    try:
                        raw_file.close()
                    except:
                        pass
                raise
        except Exception as file_error:
            print(f"保存临时文件失败: {file_error}")
            import traceback
            print("完整错误堆栈:")
            traceback.print_exc()
            # 确保清理
            if raw_file_path and os.path.exists(raw_file_path):
                try:
                    os.unlink(raw_file_path)
                except Exception as cleanup_err:
                    print(f"清理失败: {cleanup_err}")
            return jsonify({'success': False, 'error': f'保存音频文件失败: {str(file_error)}'}), 500
        
        try:
            # 统一转码为 wav 16k 单声道
            print("开始转码音频...")
            wav_path = convert_to_wav(raw_file_path)
            print(f"转码完成: {wav_path}")
            
            # 检查模型是否已加载
            if model is None:
                print("错误: 模型未加载")
                return jsonify({'success': False, 'error': '模型未加载，请稍后重试'}), 503
            
            # 检查音频长度（限制在30秒以内）
            import librosa
            try:
                print("检查音频长度...")
                y, sr = librosa.load(wav_path, sr=16000, duration=30.0)
                audio_duration = len(y) / sr
                print(f"音频时长: {audio_duration:.2f} 秒")
                if audio_duration > 30:
                    print(f"错误: 音频过长 ({audio_duration:.2f} 秒)")
                    return jsonify({'success': False, 'error': '音频过长，请限制在30秒以内'}), 400
            except Exception as e:
                print(f"音频长度检查失败: {e}")
                import traceback
                traceback.print_exc()
                # 继续处理，让whisper尝试
            
            # 识别用户话语（优化参数以加速处理）
            import time
            start_time = time.time()
            print(f"开始转写对话音频: {wav_path}")
            result = model.transcribe(
                wav_path,
                language="en",
                fp16=False,
                verbose=False,
                condition_on_previous_text=False
            )
            transcribe_time = time.time() - start_time
            print(f"对话转写完成，耗时: {transcribe_time:.2f}秒")
            user_text = result["text"].strip()
            print(f"识别文本: {user_text}")
            segs = [
                {
                    'start': float(seg.get('start', 0.0)),
                    'end': float(seg.get('end', 0.0)),
                    'text': seg.get('text', '').strip()
                } for seg in (result.get('segments') or [])
            ]
            
            # 简易意图/关键词匹配，离线生成系统回复
            lower = user_text.lower()
            reply = "I see. Could you please tell me more?"
            if any(k in lower for k in ["hello", "hi", "hey"]):
                reply = "Hello! How are you today?"
            elif any(k in lower for k in ["name", "who are you"]):
                reply = "Nice to meet you! What's your name?"
            elif any(k in lower for k in ["from", "country", "where"]):
                reply = "Where are you from?"
            elif any(k in lower for k in ["school", "student", "teacher"]):
                reply = "Do you like your school? What is your favorite subject?"
            elif any(k in lower for k in ["hobby", "hobbies", "like"]):
                reply = "What hobbies do you have? Why do you like them?"
            elif topic:
                reply = f"Let's talk about {topic}. What do you think?"
            
            print(f"系统回复: {reply}")
            
            # 依据已有反馈函数给出简单语音建议（将reference设为reply，粗略指导）
            feedback = generate_feedback(
                word_accuracy=0.7,  # 对话场景不计算准确率，提供一般性建议
                char_match=0.7,
                recognized=user_text,
                reference=reply,
                level=level
            )
            
            print("生成响应数据...")
            response_data = {
                'success': True,
                'user_text': user_text,
                'transcription': user_text,  # 添加transcription字段，前端可能需要
                'user_segments': segs,
                'system_reply': reply,
                # 前端可用系统文本做TTS并用分词做字幕，无需服务器生成
                'feedback': feedback
            }
            
            print("对话处理完成，返回结果")
            return jsonify(response_data)
        finally:
            # 清理临时文件
            try:
                if raw_file_path and os.path.exists(raw_file_path):
                    os.unlink(raw_file_path)
                    print(f"已删除临时文件: {raw_file_path}")
                elif 'raw_file' in locals() and raw_file and hasattr(raw_file, 'name') and os.path.exists(raw_file.name):
                    os.unlink(raw_file.name)
                    print(f"已删除临时文件: {raw_file.name}")
                if wav_path and os.path.exists(wav_path):
                    os.unlink(wav_path)
                    print(f"已删除临时文件: {wav_path}")
            except Exception as cleanup_error:
                print(f"清理临时文件失败: {cleanup_error}")
                import traceback
                traceback.print_exc()
    except Exception as e:
        import traceback
        error_msg = str(e)
        error_type = type(e).__name__
        print(f"对话处理错误 [{error_type}]: {error_msg}")
        print("完整错误堆栈:")
        traceback.print_exc()
        
        # 尝试清理可能残留的临时文件
        try:
            if 'raw_file_path' in locals() and raw_file_path and os.path.exists(raw_file_path):
                os.unlink(raw_file_path)
                print(f"已清理临时文件: {raw_file_path}")
            if 'wav_path' in locals() and wav_path and os.path.exists(wav_path):
                os.unlink(wav_path)
                print(f"已清理临时文件: {wav_path}")
        except Exception as cleanup_err:
            print(f"清理临时文件时出错: {cleanup_err}")
        
        # 返回更详细的错误信息
        return jsonify({
            'success': False, 
            'error': f'对话失败: {error_msg}',
            'error_type': error_type
        }), 500

def calculate_char_match(reference, recognized):
    """计算字符匹配率"""
    if not reference or not recognized:
        return 0
    
    # 简单的字符匹配算法
    match_count = 0
    min_len = min(len(reference), len(recognized))
    
    for i in range(min_len):
        if reference[i] == recognized[i]:
            match_count += 1
    
    return match_count / len(reference) if reference else 0

def extract_audio_features(audio_path):
    """提取音频特征（优化：限制音频长度）"""
    try:
        # 只加载前30秒，避免处理过长音频
        y, sr = librosa.load(audio_path, sr=16000, duration=30.0)
        
        features = {
            'duration': len(y) / sr,
            'rms_energy': np.mean(librosa.feature.rms(y=y)),
            'zero_crossing_rate': np.mean(librosa.feature.zero_crossing_rate(y))
        }
        
        return features
    except Exception as e:
        print(f"特征提取错误: {e}")
        return {'duration': 0}

def calculate_overall_score(word_accuracy, char_match, confidence, audio_features):
    """计算综合评分"""
    # 权重分配
    score = (word_accuracy * 0.5 + 
             char_match * 0.3 + 
             confidence * 0.2)
    
    # 音频质量调整
    duration = audio_features.get('duration', 0)
    if duration < 1.0:  # 录音太短
        score *= 0.7
    elif duration > 10.0:  # 录音太长
        score *= 0.9
    
    return score * 100

def generate_feedback(word_accuracy, char_match, recognized, reference, level):
    """生成个性化反馈"""
    feedback = []
    
    # 根据准确率给出总体评价
    if word_accuracy >= 0.9:
        feedback.append("🎉 发音非常准确！语音清晰，继续保持！")
    elif word_accuracy >= 0.7:
        feedback.append("👍 发音不错，大部分单词都很准确")
    elif word_accuracy >= 0.5:
        feedback.append("💪 基本可以理解，但需要注意一些单词的发音")
    else:
        feedback.append("🔍 需要更多练习，建议从基础单词开始")
    
    # 具体建议
    if char_match < 0.8:
        feedback.append("注意单词的完整发音，不要遗漏音节")
    
    # 根据学生水平给出不同建议
    if level == 'beginner':
        feedback.append("建议多听多模仿，注意每个单词的发音")
    elif level == 'intermediate':
        feedback.append("可以尝试提高语速和流利度")
    else:
        feedback.append("注意语音语调的变化，让表达更自然")
    
    # 识别文本与参考文本的差异提示
    if recognized.lower() != reference.lower():
        feedback.append(f"系统识别: '{recognized}'")
    
    return feedback

@app.route('/api/voices')
def list_voices():
    """返回推荐的英文神经语音列表（静态推荐，避免实时拉取耗时）"""
    voices = [
        {"name": "en-US-JennyNeural", "lang": "en-US", "desc": "Female, natural"},
        {"name": "en-US-GuyNeural", "lang": "en-US", "desc": "Male, natural"},
        {"name": "en-GB-LibbyNeural", "lang": "en-GB", "desc": "Female, British"},
        {"name": "en-GB-RyanNeural", "lang": "en-GB", "desc": "Male, British"}
    ]
    return jsonify(voices)

@app.route('/api/tts', methods=['POST'])
def tts_online():
    """使用 edge-tts 在线合成高质量语音，返回MP3音频"""
    tmp_mp3 = None
    try:
        data = request.get_json(force=True, silent=True) or {}
        text = data.get('text', '').strip()
        voice = data.get('voice', 'en-US-JennyNeural')
        rate = float(data.get('rate', 1.0))  # 0.5~2.0
        pitch = float(data.get('pitch', 1.0))  # 0.5~2.0
        if not text:
            return jsonify({'success': False, 'error': '缺少文本'}), 400
        
        # 限制文本长度
        if len(text) > 1000:
            return jsonify({'success': False, 'error': '文本过长，请限制在1000字符以内'}), 400
        
        rate_pct = f"{int((rate - 1.0) * 100):+d}%"
        # 将相对倍数转换为半音（semitone）单位，edge-tts支持如 +2st/-3st
        try:
            import math
            st = int(round(12 * math.log2(max(0.1, pitch))))  # 限制避免无效
            if st == 0:
                pitch_pct = "+0Hz"
            else:
                st = max(-12, min(12, st))
                pitch_pct = f"{st:+d}st"
        except Exception:
            pitch_pct = "+0Hz"
        tmp_mp3 = os.path.join(tempfile.gettempdir(), f"tts-{uuid.uuid4().hex}.mp3")
        asyncio.run(synthesize_with_edge_tts(text, voice, rate_pct, pitch_pct, tmp_mp3))
        
        if not os.path.exists(tmp_mp3) or os.path.getsize(tmp_mp3) == 0:
            return jsonify({'success': False, 'error': 'TTS 生成音频失败'}), 500
        
        return send_file(tmp_mp3, mimetype='audio/mpeg', as_attachment=False, download_name='speech.mp3')
    except Exception as e:
        import traceback
        print(f"在线TTS错误: {e}")
        print(traceback.format_exc())
        if tmp_mp3 and os.path.exists(tmp_mp3):
            try:
                os.unlink(tmp_mp3)
            except:
                pass
        return jsonify({'success': False, 'error': f'在线TTS失败: {str(e)}'}), 500

async def synthesize_with_edge_tts(text, voice, rate_pct, pitch_pct, out_path):
    import edge_tts
    communicate = edge_tts.Communicate(text, voice=voice, rate=rate_pct, pitch=pitch_pct)
    with open(out_path, 'wb') as f:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])

@app.route('/api/tts_offline', methods=['POST'])
def tts_offline():
    """使用 Piper 离线合成语音，返回 WAV 音频。
    需要已安装 Piper 可执行文件与本地模型。
    优先读取环境变量：PIPER_BIN, PIPER_MODEL_PATH；
    否则尝试使用默认路径 models/piper/en_US-lessac-medium.onnx
    """
    out_wav = None
    try:
        data = request.get_json(force=True, silent=True) or {}
        text = data.get('text', '').strip()
        if not text:
            return jsonify({'success': False, 'error': '缺少文本'}), 400
        
        # 限制文本长度
        if len(text) > 1000:
            return jsonify({'success': False, 'error': '文本过长，请限制在1000字符以内'}), 400

        # 尝试从环境变量获取，如果没有则使用默认路径
        piper_bin = os.environ.get('PIPER_BIN')
        if not piper_bin:
            # 尝试默认路径
            default_piper = os.path.join('piper_bin', 'piper', 'piper.exe')
            if os.path.isfile(default_piper):
                piper_bin = default_piper
            else:
                piper_bin = 'piper'  # 最后尝试在 PATH 中查找
        
        default_model = os.path.join('models', 'piper', 'en_US-lessac-medium.onnx')
        model_path = os.environ.get('PIPER_MODEL_PATH', default_model)

        # 可执行与模型存在性检查
        # 如果 piper_bin 是完整路径，直接检查文件是否存在；否则使用 shutil.which 查找
        if os.path.isfile(piper_bin):
            # 完整路径，直接使用
            pass
        elif os.path.isabs(piper_bin):
            # 绝对路径但文件不存在
            return jsonify({'success': False, 'error': f'未找到 Piper 可执行文件: {piper_bin}，请检查 PIPER_BIN 环境变量'}), 500
        else:
            # 命令名，尝试在 PATH 中查找
            found_bin = shutil.which(piper_bin)
            if found_bin:
                piper_bin = found_bin
            else:
                return jsonify({'success': False, 'error': '未找到 Piper 可执行文件，请安装并配置 PIPER_BIN 环境变量'}), 500
        
        if not os.path.exists(model_path):
            return jsonify({'success': False, 'error': f'未找到 Piper 模型: {model_path}，请下载后配置 PIPER_MODEL_PATH'}), 500

        # 合成到临时 wav
        fd, out_wav = tempfile.mkstemp(suffix='.wav')
        os.close(fd)
        cmd = [piper_bin, '-m', model_path, '-f', out_wav]
        # Piper 从 stdin 读取文本，添加超时（60秒）
        try:
            subprocess.run(cmd, input=text.encode('utf-8'), check=True, timeout=60)
        except subprocess.TimeoutExpired:
            if os.path.exists(out_wav):
                try:
                    os.unlink(out_wav)
                except:
                    pass
            return jsonify({'success': False, 'error': 'Piper 处理超时，请尝试较短的文本'}), 500
        
        if not os.path.exists(out_wav) or os.path.getsize(out_wav) == 0:
            return jsonify({'success': False, 'error': 'Piper 生成音频失败'}), 500
        
        return send_file(out_wav, mimetype='audio/wav', as_attachment=False, download_name='speech.wav')
    except subprocess.CalledProcessError as e:
        if out_wav and os.path.exists(out_wav):
            try:
                os.unlink(out_wav)
            except:
                pass
        return jsonify({'success': False, 'error': f'Piper 运行失败: {e}'}), 500
    except Exception as e:
        import traceback
        print(f"离线TTS错误: {e}")
        print(traceback.format_exc())
        if out_wav and os.path.exists(out_wav):
            try:
                os.unlink(out_wav)
            except:
                pass
        return jsonify({'success': False, 'error': f'离线TTS失败: {str(e)}'}), 500

# 错误处理
@app.errorhandler(413)
def request_entity_too_large(error):
    return jsonify({'success': False, 'error': '文件过大，请限制在5MB以内（建议录音时长不超过30秒）'}), 413

@app.errorhandler(500)
def internal_error(error):
    return jsonify({'success': False, 'error': '服务器内部错误，请稍后重试'}), 500

@app.errorhandler(404)
def not_found(error):
    return jsonify({'success': False, 'error': '请求的资源不存在'}), 404

if __name__ == '__main__':
    load_models()
    # 禁用自动重载，避免系统库文件变化导致频繁重启
    app.run(host='0.0.0.0', port=5000, debug=False, use_reloader=False, threaded=True)