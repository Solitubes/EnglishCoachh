// english-coach/static/js/script.js
class EnglishCoach {
    constructor() {
        this.mediaRecorder = null;
        this.audioChunks = [];
        this.isRecording = false;
        this.currentScenario = null;
        this.studentLevel = 'beginner';
		this.mode = 'read'; // read | shadow | dialog
		this.currentBlob = null; // 最近一次录音的音频用于回放
        
        this.initializeEventListeners();
        this.loadScenarios();
        // 初始化UI状态
        this.onModeChanged();
        // 确保TTS控制区域在初始化时可见（如果模式支持）
        setTimeout(() => {
            this.ensureTTSControlsVisible();
        }, 100);
    }
    
    ensureTTSControlsVisible() {
        // 强制确保TTS控制区域可见
        const ttsControls = document.getElementById('ttsControls');
        if (ttsControls) {
            const showTTS = this.mode === 'read' || this.mode === 'shadow';
            if (showTTS) {
                ttsControls.style.display = 'block';
                ttsControls.style.visibility = 'visible';
                // 确保所有子元素可见
                const rows = ttsControls.querySelectorAll('.tts-row');
                rows.forEach(row => {
                    row.style.display = 'flex';
                    row.style.visibility = 'visible';
                });
                // 确保所有按钮可见
                const buttons = ttsControls.querySelectorAll('button');
                buttons.forEach(btn => {
                    btn.style.display = 'inline-block';
                    btn.style.visibility = 'visible';
                });
            }
        }
    }
    
    initializeEventListeners() {
		// 自定义文本与文件
		const txt = document.getElementById('userText');
		const file = document.getElementById('textFile');
		const useBtn = document.getElementById('useTextBtn');
		const clearBtn = document.getElementById('clearTextBtn');
		if (file) {
			file.addEventListener('change', async (e) => {
				const f = e.target.files && e.target.files[0];
				if (!f) return;
				try {
					const content = await f.text();
					txt.value = content.trim();
				} catch (err) {
					console.error('读取文件失败', err);
					this.showError('读取TXT失败，请确认文件编码为UTF-8');
				}
			});
		}
		if (useBtn) {
			useBtn.addEventListener('click', () => {
				const content = (txt.value || '').trim();
				if (!content) {
					this.showError('请输入或上传要朗读/跟读的文本');
					return;
				}
				this.setCurrentText(content);
			});
		}
		if (clearBtn) {
			clearBtn.addEventListener('click', () => {
				txt.value = '';
			});
		}
		
		// 模式切换（只处理有 data-mode 属性的按钮）
		document.querySelectorAll('.mode-tab[data-mode]').forEach(btn => {
			btn.addEventListener('click', () => {
				// 只移除模式切换按钮的active状态
				document.querySelectorAll('.mode-tab[data-mode]').forEach(b => b.classList.remove('active'));
				btn.classList.add('active');
				this.mode = btn.dataset.mode;
				this.onModeChanged();
			});
		});
		
        // 等级选择
        document.getElementById('levelSelect').addEventListener('change', (e) => {
            this.studentLevel = e.target.value;
        });
        
        // 录音按钮
        document.getElementById('recordBtn').addEventListener('click', () => {
            this.toggleRecording();
        });
		
		// TTS 按钮
		document.getElementById('ttsPlayBtn').addEventListener('click', () => this.playTTS());
		document.getElementById('ttsStopBtn').addEventListener('click', () => this.stopTTS());
		document.getElementById('edgePlayBtn').addEventListener('click', () => this.playOnlineTTS());
		document.getElementById('piperPlayBtn').addEventListener('click', () => this.playOfflinePiper());
		
		// 载入语音列表
		this.populateVoices();
		if ('speechSynthesis' in window) {
			window.speechSynthesis.onvoiceschanged = () => this.populateVoices();
		}
		
		// 加载在线语音列表
		this.populateEdgeVoices();
    }
	
	setCurrentText(text) {
		// 移除卡片的active态
		const cards = document.querySelectorAll('.scenario-card');
		cards.forEach(card => card.classList.remove('active'));
		// 设置当前文本
		this.currentScenario = text;
		const textDisplay = document.getElementById('textDisplay');
		if (textDisplay) {
			textDisplay.textContent = text;
		}
		
		// 注意：对话模式不需要参考文本，所以不自动切换模式
		// 只有在非对话模式下选择文本时，才确保TTS控制可见
		if (this.mode !== 'dialog') {
			// 确保TTS控制区域可见
			this.ensureTTSControlsVisible();
			
			// 启用所有按钮（仅在非对话模式下）
			const recordBtn = document.getElementById('recordBtn');
			if (recordBtn) recordBtn.disabled = false;
			
			const ttsPlayBtn = document.getElementById('ttsPlayBtn');
			if (ttsPlayBtn) ttsPlayBtn.disabled = false;
			
			const ttsStopBtn = document.getElementById('ttsStopBtn');
			if (ttsStopBtn) ttsStopBtn.disabled = false;
			
			const edgeBtn = document.getElementById('edgePlayBtn');
			if (edgeBtn) edgeBtn.disabled = false;
			
			const piperBtn = document.getElementById('piperPlayBtn');
			if (piperBtn) piperBtn.disabled = false;
		} else {
			// 对话模式下，只启用录音按钮
			const recordBtn = document.getElementById('recordBtn');
			if (recordBtn) recordBtn.disabled = false;
		}
		
		// 清理旧结果
		this.hideResults();
	}
    
    async loadScenarios() {
        try {
            const response = await fetch('/api/scenarios');
            const scenarios = await response.json();
            this.displayScenarios(scenarios);
        } catch (error) {
            console.error('加载情景失败:', error);
            this.showError('无法加载练习情景，请刷新页面重试');
        }
    }
    
    displayScenarios(scenarios) {
        const grid = document.getElementById('scenarioGrid');
        grid.innerHTML = scenarios.map(scenario => `
            <div class="scenario-card" onclick="app.selectScenario(${scenario.id})" 
                 data-text="${scenario.text}">
                <h3>${scenario.name}</h3>
                <p>"${scenario.text}"</p>
                <div class="translation">${scenario.translation}</div>
                <span class="difficulty ${scenario.difficulty}">
                    ${this.getDifficultyText(scenario.difficulty)}
                </span>
            </div>
        `).join('');
    }
    
    getDifficultyText(difficulty) {
        const difficultyMap = {
            'easy': '初级',
            'medium': '中级',
            'hard': '高级'
        };
        return difficultyMap[difficulty] || difficulty;
    }
    
    selectScenario(scenarioId) {
        // 移除所有卡片的active类
        const cards = document.querySelectorAll('.scenario-card');
        cards.forEach(card => card.classList.remove('active'));
        
        // 添加active类到选中的卡片
        const selectedCard = document.querySelector(`[onclick="app.selectScenario(${scenarioId})"]`);
        if (selectedCard) {
            selectedCard.classList.add('active');
            
            // 更新显示的文本
            const text = selectedCard.dataset.text;
            const textDisplay = document.getElementById('textDisplay');
            if (textDisplay) {
                textDisplay.textContent = text;
            }
            this.currentScenario = text;
            
            // 确保TTS控制区域可见
            const ttsControls = document.getElementById('ttsControls');
            if (ttsControls) {
                const showTTS = this.mode === 'read' || this.mode === 'shadow';
                if (showTTS) {
                    ttsControls.style.display = 'block';
                }
            }
            
			// 启用所有按钮
			const recordBtn = document.getElementById('recordBtn');
			if (recordBtn) recordBtn.disabled = false;
			
			const ttsPlayBtn = document.getElementById('ttsPlayBtn');
			if (ttsPlayBtn) ttsPlayBtn.disabled = false;
			
			const ttsStopBtn = document.getElementById('ttsStopBtn');
			if (ttsStopBtn) ttsStopBtn.disabled = false;
			
			const edgeBtn = document.getElementById('edgePlayBtn');
			if (edgeBtn) edgeBtn.disabled = false;
			
			const piperBtn = document.getElementById('piperPlayBtn');
			if (piperBtn) piperBtn.disabled = false;
        }
        
        // 隐藏之前的结果
        this.hideResults();
    }
    
	onModeChanged() {
		// 切换UI可见性
		const showTTS = this.mode === 'read' || this.mode === 'shadow';
		const ttsControls = document.getElementById('ttsControls');
		if (ttsControls) {
			if (showTTS) {
				// 支持TTS的模式，强制显示
				ttsControls.style.display = 'block';
				ttsControls.style.visibility = 'visible';
				// 确保所有子元素可见
				const rows = ttsControls.querySelectorAll('.tts-row');
				rows.forEach(row => {
					row.style.display = 'flex';
					row.style.visibility = 'visible';
				});
				// 确保所有按钮可见（即使可能被禁用）
				const buttons = ttsControls.querySelectorAll('button');
				buttons.forEach(btn => {
					btn.style.display = 'inline-block';
					btn.style.visibility = 'visible';
				});
			} else {
				// 对话模式，强制隐藏TTS控制（使用 !important 确保覆盖CSS）
				ttsControls.style.setProperty('display', 'none', 'important');
				ttsControls.style.setProperty('visibility', 'hidden', 'important');
				// 隐藏所有子元素
				const rows = ttsControls.querySelectorAll('.tts-row');
				rows.forEach(row => {
					row.style.setProperty('display', 'none', 'important');
				});
				// 隐藏所有按钮
				const buttons = ttsControls.querySelectorAll('button');
				buttons.forEach(btn => {
					btn.style.setProperty('display', 'none', 'important');
				});
			}
		}
		
		// 显示/隐藏场景选择区域
		const scenarioSection = document.querySelector('.scenario-section');
		if (scenarioSection) {
			scenarioSection.style.display = this.mode === 'dialog' ? 'none' : 'block';
		}
		
		// 显示/隐藏对话模式提示
		const dialogHint = document.getElementById('dialogHint');
		if (dialogHint) {
			dialogHint.classList.toggle('hidden', this.mode !== 'dialog');
		}
		
		// 对话模式下，隐藏文本显示区域（因为不需要参考文本）
		const textDisplay = document.getElementById('textDisplay');
		if (textDisplay) {
			textDisplay.style.display = this.mode === 'dialog' ? 'none' : 'block';
		}
		
		// 英语水平选择器：示例朗读和对话模式不需要，只在跟读矫正模式显示
		const levelSelector = document.querySelector('.level-selector');
		if (levelSelector) {
			levelSelector.style.display = (this.mode === 'dialog' || this.mode === 'read') ? 'none' : 'flex';
		}
		
		// 隐藏回放音频和字幕区域
		const playbackAudio = document.getElementById('playbackAudio');
		if (playbackAudio) {
			// 示例朗读和对话模式都不需要回放音频
			playbackAudio.style.display = (this.mode === 'dialog' || this.mode === 'read') ? 'none' : 'block';
		}
		const asrCaption = document.getElementById('asrCaption');
		if (asrCaption) {
			// 示例朗读和对话模式都不需要ASR字幕
			asrCaption.style.display = (this.mode === 'dialog' || this.mode === 'read') ? 'none' : 'block';
		}
		
		// 示例朗读模式下，隐藏录音按钮和状态显示
		const recordBtn = document.getElementById('recordBtn');
		if (recordBtn) {
			recordBtn.style.display = this.mode === 'read' ? 'none' : 'inline-block';
		}
		const status = document.getElementById('status');
		if (status) {
			status.style.display = this.mode === 'read' ? 'none' : 'block';
		}
		
		// 对话模式下，隐藏加载提示中的"评估"文字（改为"处理"）
		const loading = document.getElementById('loading');
		if (loading) {
			const loadingText = loading.querySelector('p');
			if (loadingText) {
				if (this.mode === 'dialog') {
					loadingText.textContent = 'AI正在处理您的对话...';
				} else {
					loadingText.textContent = 'AI正在评估您的发音...';
				}
			}
		}
		
		// 显示/隐藏聊天界面和评估界面
		const chatContainer = document.getElementById('chatContainer');
		const resultSection = document.getElementById('resultSection');
		
		if (this.mode === 'dialog') {
			// 对话模式：显示聊天界面，隐藏评估界面和场景选择
			if (chatContainer) {
				chatContainer.classList.remove('hidden');
			}
			if (resultSection) {
				resultSection.style.display = 'none';
			}
		} else if (this.mode === 'read') {
			// 示例朗读模式：隐藏聊天界面和评估界面（不需要评估结果）
			if (chatContainer) {
				chatContainer.classList.add('hidden');
			}
			if (resultSection) {
				resultSection.style.display = 'none';
			}
		} else {
			// 跟读矫正模式：隐藏聊天界面，显示评估界面和场景选择
			if (chatContainer) {
				chatContainer.classList.add('hidden');
			}
			if (resultSection) {
				resultSection.style.display = 'block';
			}
		}
		
		// 如果已经有选中的文本，且模式支持TTS，则启用播放按钮
		if (this.currentScenario && (this.mode === 'read' || this.mode === 'shadow')) {
			const ttsPlayBtn = document.getElementById('ttsPlayBtn');
			if (ttsPlayBtn) ttsPlayBtn.disabled = false;
			
			const ttsStopBtn = document.getElementById('ttsStopBtn');
			if (ttsStopBtn) ttsStopBtn.disabled = false;
			
			const edgeBtn = document.getElementById('edgePlayBtn');
			if (edgeBtn) edgeBtn.disabled = false;
			
			const piperBtn = document.getElementById('piperPlayBtn');
			if (piperBtn) piperBtn.disabled = false;
		}
		
		// 对话模式下，如果聊天记录为空，添加欢迎消息
		if (this.mode === 'dialog') {
			// 对话模式下，启用录音按钮（不需要选择场景）
			const recordBtn = document.getElementById('recordBtn');
			if (recordBtn && recordBtn.style.display !== 'none') {
				recordBtn.disabled = false;
			}
			
			const chatMessages = document.getElementById('chatMessages');
			if (chatMessages && chatMessages.children.length === 0) {
				// 延迟添加欢迎消息，确保 addChatMessage 方法已定义
				setTimeout(() => {
					if (this.addChatMessage) {
						this.addChatMessage('system', 'Hello! I\'m your English conversation partner. Let\'s start practicing! Click the record button to begin.');
					}
				}, 100);
			}
		}
	}
	
	async playOfflinePiper() {
		if (!this.currentScenario) {
			this.showError('请先选择或输入要朗读的文本！');
			return;
		}
		try {
			// 创建带超时的 fetch 请求（60秒超时）
			const controller = new AbortController();
			const timeoutId = setTimeout(() => controller.abort(), 60000); // 60秒
			
			const resp = await fetch('/api/tts_offline', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ text: this.currentScenario }),
				signal: controller.signal
			});
			
			clearTimeout(timeoutId);
			if (!resp.ok) {
				const err = await resp.json().catch(()=>({error: resp.statusText}));
				throw new Error(err.error || '离线TTS失败');
			}
			const blob = await resp.blob();
			const audioUrl = URL.createObjectURL(blob);
			const audioEl = document.getElementById('playbackAudio');
			const captionEl = document.getElementById('ttsCaption');
			audioEl.src = audioUrl;
			captionEl.textContent = '';
			// 句子级字幕按时长均分
			const sentences = this.currentScenario.match(/[^.!?]+[.!?]?/g) || [this.currentScenario];
			await audioEl.play();
			const dur = await new Promise(r => {
				if (!isFinite(audioEl.duration) || audioEl.duration === 0) {
					audioEl.onloadedmetadata = () => r(audioEl.duration);
				} else r(audioEl.duration);
			});
			const weights = sentences.map(s => Math.max(1, s.trim().length));
			const total = weights.reduce((a,b)=>a+b,0);
			const times = [];
			let acc = 0;
			for (let i=0;i<weights.length;i++) {
				const segDur = dur * (weights[i] / total);
				times.push([acc, acc + segDur]);
				acc += segDur;
			}
			const handler = () => {
				const t = audioEl.currentTime;
				for (let i=0;i<times.length;i++) {
					if (t >= times[i][0] && t <= times[i][1]) {
						captionEl.textContent = sentences[i].trim();
						break;
					}
				}
			};
			audioEl.removeEventListener('timeupdate', audioEl._piperHandler || (()=>{}));
			audioEl._piperHandler = handler;
			audioEl.addEventListener('timeupdate', handler);
		} catch (e) {
			let errorMsg = '离线朗读失败';
			if (e.name === 'AbortError') {
				errorMsg = '请求超时，请尝试较短的文本或稍后重试';
			} else if (e.message) {
				if (e.message.includes('Failed to fetch') || e.message.includes('NetworkError')) {
					errorMsg = '网络连接失败，请检查网络连接或稍后重试';
				} else {
					errorMsg = '离线朗读失败：' + e.message;
				}
			}
			this.showError(errorMsg);
		}
	}
	
    async toggleRecording() {
        if (this.isRecording) {
            this.stopRecording();
        } else {
            await this.startRecording();
        }
    }
    
    async startRecording() {
		if (!this.currentScenario && this.mode !== 'dialog') {
            this.showError('请先选择一个练习情景！');
            return;
        }
        
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ 
                audio: {
                    channelCount: 1,
                    sampleRate: 16000,
                    sampleSize: 16
                } 
            });
            
            this.mediaRecorder = new MediaRecorder(stream, { 
                mimeType: 'audio/webm;codecs=opus' 
            });
            this.audioChunks = [];
            
            this.mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    this.audioChunks.push(event.data);
                }
            };
            
            this.mediaRecorder.onstop = () => {
				this.processRecording();
                stream.getTracks().forEach(track => track.stop());
            };
            
            this.mediaRecorder.start(100); // 每100ms收集一次数据
            this.isRecording = true;
            
            this.updateUIForRecording(true);
            
        } catch (error) {
            console.error('录音失败:', error);
            this.showError('无法访问麦克风，请检查权限设置');
        }
    }
    
    stopRecording() {
        if (this.mediaRecorder && this.isRecording) {
            this.mediaRecorder.stop();
            this.isRecording = false;
            this.updateUIForRecording(false);
        }
    }
    
    updateUIForRecording(recording) {
        const recordBtn = document.getElementById('recordBtn');
        const status = document.getElementById('status');
        
        if (recording) {
            recordBtn.innerHTML = '⏹️ 停止录音';
            recordBtn.classList.add('recording');
			status.textContent = '录音中...';
        } else {
            recordBtn.innerHTML = '🎤 开始录音';
            recordBtn.classList.remove('recording');
			status.textContent = '处理中...';
            this.showLoading(true);
        }
    }
    
    async processRecording() {
        try {
            const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
			this.currentBlob = audioBlob;
			
			// 检查当前模式，对话模式调用对话处理
			console.log('当前模式:', this.mode); // 调试日志
			if (this.mode === 'dialog') {
				console.log('进入对话模式处理'); // 调试日志
				await this.processDialog(audioBlob);
				return;
			}
			
			console.log('进入评估模式处理'); // 调试日志
			
            const formData = new FormData();
            formData.append('audio', audioBlob, 'recording.webm');
            formData.append('text', this.currentScenario);
            formData.append('level', this.studentLevel);
            
            // 创建带超时的 fetch 请求（180秒超时，给tiny模型更多时间）
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 180000); // 180秒
            
            const response = await fetch('/api/evaluate', {
                method: 'POST',
                body: formData,
                signal: controller.signal,
                // 添加keepalive以保持连接
                keepalive: false
            });
            
            clearTimeout(timeoutId);
            
            if (!response.ok) {
                let errorMsg = '评估失败';
                try {
                    const errorData = await response.json();
                    errorMsg = errorData.error || errorMsg;
                } catch {
                    errorMsg = `服务器错误 (${response.status})`;
                }
                throw new Error(errorMsg);
            }
            
            const result = await response.json();
            
            if (!result.success) {
                throw new Error(result.error || '评估失败');
            }
            
            this.displayResults(result);
			this.playbackWithCaptions(audioBlob, result.segments || []);
            
        } catch (error) {
            console.error('处理录音失败:', error);
            let errorMessage = '评估失败，请重试';
            if (error.name === 'AbortError') {
                errorMessage = '请求超时（超过3分钟）。请尝试较短的录音（建议10-20秒）或稍后重试';
            } else if (error.message) {
                if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError') || error.message.includes('网络连接失败') || error.message.includes('ERR_CONNECTION_REFUSED')) {
                    errorMessage = '无法连接到服务器。请确保应用正在运行，然后刷新页面重试';
                } else {
                    errorMessage = '评估失败: ' + error.message;
                }
            }
            this.showError(errorMessage);
		} finally {
            this.showLoading(false);
            const statusEl = document.getElementById('status');
            if (statusEl) {
                statusEl.textContent = '准备就绪';
            }
        }
    }
    
	// 添加聊天消息到聊天界面
	addChatMessage(sender, text, timestamp = null) {
		const chatMessages = document.getElementById('chatMessages');
		if (!chatMessages) return;
		
		if (!timestamp) {
			timestamp = new Date();
		}
		
		const messageDiv = document.createElement('div');
		messageDiv.className = `chat-message ${sender}`;
		
		const timeStr = timestamp.toLocaleTimeString('zh-CN', { 
			hour: '2-digit', 
			minute: '2-digit' 
		});
		
		const avatarText = sender === 'user' ? '我' : 'AI';
		
		messageDiv.innerHTML = `
			<div class="chat-avatar">${avatarText}</div>
			<div class="chat-bubble-wrapper">
				<div class="chat-bubble">${this.escapeHtml(text)}</div>
				<div class="chat-message-time">${timeStr}</div>
			</div>
		`;
		
		chatMessages.appendChild(messageDiv);
		
		// 滚动到底部
		chatMessages.scrollTop = chatMessages.scrollHeight;
	}
	
	// HTML转义工具函数
	escapeHtml(text) {
		const div = document.createElement('div');
		div.textContent = text;
		return div.innerHTML;
	}
    
	async processDialog(audioBlob) {
		try {
			const formData = new FormData();
			formData.append('audio', audioBlob, 'utterance.webm');
			formData.append('level', this.studentLevel);
			// 可选：话题引导 formData.append('topic', 'school');
			
			// 创建带超时的 fetch 请求（180秒超时）
			const controller = new AbortController();
			const timeoutId = setTimeout(() => controller.abort(), 180000); // 180秒
			
			const response = await fetch('/api/converse', { 
				method: 'POST', 
				body: formData,
				signal: controller.signal,
				keepalive: false
			});
			
			clearTimeout(timeoutId);
			
			if (!response.ok) {
				let errorMsg = '对话失败';
				try {
					const errorData = await response.json();
					errorMsg = errorData.error || errorMsg;
				} catch {
					errorMsg = `服务器错误 (${response.status})`;
				}
				throw new Error(errorMsg);
			}
			
			const result = await response.json();
			if (!result.success) {
				throw new Error(result.error || '对话失败');
			}
			
			// 获取用户说的话（从识别结果或转录）
			const userText = result.user_text || result.transcription || '[语音消息]';
			
			// 添加用户消息到聊天界面
			this.addChatMessage('user', userText);
			
			// 显示用户字幕（回放）
			const chatCaption = document.getElementById('chatCaption');
			if (chatCaption && result.user_segments && result.user_segments.length > 0) {
				this.playbackWithCaptions(audioBlob, result.user_segments, chatCaption);
			} else {
				this.playbackWithCaptions(audioBlob, result.user_segments || []);
			}
			
			// 添加系统回复到聊天界面
			if (result.system_reply) {
				this.addChatMessage('system', result.system_reply);
				
				// 系统回复TTS + 字幕
				if (chatCaption) {
					this.speakTextNaturally(result.system_reply, chatCaption);
				}
			}
			
			// 如果有反馈，也添加到聊天界面（可选）
			if (result.feedback && result.feedback.length > 0) {
				const feedbackText = result.feedback.join(' ');
				this.addChatMessage('system', `💡 ${feedbackText}`);
			}
		} catch (error) {
			console.error('对话处理失败:', error);
			let errorMessage = '对话失败，请重试';
			if (error.name === 'AbortError') {
				errorMessage = '请求超时（超过3分钟）。请尝试较短的录音（建议10-20秒）或稍后重试';
			} else if (error.message) {
				if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError') || error.message.includes('网络连接失败') || error.message.includes('ERR_CONNECTION_REFUSED')) {
					errorMessage = '无法连接到服务器。请确保应用正在运行，然后刷新页面重试';
				} else {
					errorMessage = '对话失败: ' + error.message;
				}
			}
			this.showError(errorMessage);
			// 将错误消息也添加到聊天界面
			this.addChatMessage('system', `❌ ${errorMessage}`);
		} finally {
			this.showLoading(false);
			const statusEl = document.getElementById('status');
			if (statusEl) {
				statusEl.textContent = '准备就绪';
			}
		}
	}
	
    displayResults(result) {
        if (!result.success) {
            this.showError('评估失败: ' + result.error);
            return;
        }
        
        // 更新分数圆圈
        const scoreCircle = document.getElementById('scoreCircle');
        scoreCircle.style.setProperty('--score', `${result.overall_score}%`);
        scoreCircle.querySelector('span').textContent = result.overall_score;
        
        // 更新各项指标
        document.getElementById('wordAccuracy').textContent = result.word_accuracy + '%';
        document.getElementById('charMatch').textContent = result.char_match_rate + '%';
        document.getElementById('confidence').textContent = result.confidence + '%';
        document.getElementById('duration').textContent = result.audio_duration.toFixed(1) + 's';
        
        // 更新反馈
        const feedbackList = document.getElementById('feedbackList');
        feedbackList.innerHTML = result.feedback.map(fb => `
            <div class="feedback-item">${fb}</div>
        `).join('');
        
        // 显示识别文本对比
        const comparisonDiv = document.getElementById('textComparison');
        comparisonDiv.innerHTML = `
            <div><strong>您的发音:</strong> ${result.recognized_text}</div>
            <div><strong>参考文本:</strong> ${result.reference_text}</div>
        `;
        comparisonDiv.classList.remove('hidden');
        
        // 显示结果区域
        document.getElementById('resultSection').style.display = 'block';
        
        // 滚动到结果区域
        document.getElementById('resultSection').scrollIntoView({ 
            behavior: 'smooth',
            block: 'start'
        });
    }
    
    hideResults() {
        document.getElementById('resultSection').style.display = 'none';
        document.getElementById('textComparison').classList.add('hidden');
    }
    
    showLoading(show) {
        document.getElementById('loading').style.display = show ? 'block' : 'none';
    }
    
    showError(message) {
        // 使用更优雅的错误提示
        const errorDiv = document.createElement('div');
        errorDiv.className = 'error-toast';
        errorDiv.textContent = message;
        errorDiv.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #ef4444;
            color: white;
            padding: 16px 24px;
            border-radius: 8px;
            box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
            z-index: 10000;
            max-width: 400px;
            animation: slideIn 0.3s ease-out;
        `;
        document.body.appendChild(errorDiv);
        
        // 3秒后自动移除
        setTimeout(() => {
            errorDiv.style.animation = 'slideOut 0.3s ease-out';
            setTimeout(() => {
                if (errorDiv.parentNode) {
                    errorDiv.parentNode.removeChild(errorDiv);
                }
            }, 300);
        }, 3000);
    }
	
	// ---------- TTS 与字幕 ----------
	playTTS() {
		if (!this.currentScenario) {
			this.showError('请先选择一个练习情景！');
			return;
		}
		this.speakTextNaturally(this.currentScenario, document.getElementById('ttsCaption'));
	}
	
	stopTTS() {
		try {
			window.speechSynthesis.cancel();
		} catch (e) {}
	}
	
	populateVoices() {
		const sel = document.getElementById('voiceSelect');
		if (!('speechSynthesis' in window) || !sel) return;
		const voices = window.speechSynthesis.getVoices();
		if (!voices || voices.length === 0) return;
		// 优先英文且更自然的系统/云端声音
		const preferred = voices.filter(v => /en(-|_|$)/i.test(v.lang));
		const list = preferred.length ? preferred : voices;
		const prev = sel.value;
		sel.innerHTML = list.map(v => `<option value="${v.name}">${v.name} (${v.lang})</option>`).join('');
		// 选中更像自然语音的候选
		const pick = list.find(v => /Microsoft|Google|Natural/i.test(v.name)) || list[0];
		sel.value = prev && list.find(v => v.name === prev) ? prev : (pick && pick.name);
	}
	
	speakTextNaturally(text, captionEl) {
		if (!('speechSynthesis' in window)) {
			this.showError('当前浏览器不支持语音合成功能');
			return;
		}
		this.stopTTS();
		captionEl.textContent = '';
		
		// 读取控件
		const rate = parseFloat(document.getElementById('rateRange')?.value || '0.95');
		const pitch = parseFloat(document.getElementById('pitchRange')?.value || '1.0');
		const voiceName = document.getElementById('voiceSelect')?.value;
		const pauseBetween = document.getElementById('sentencePause')?.checked;
		
		// 句子级分块并插入短暂停顿，语流更自然
		const sentences = text.match(/[^.!?]+[.!?]?/g) || [text];
		let spoken = '';
		
		const speakSentence = (sentence, isLast) => new Promise(resolve => {
			const utter = new SpeechSynthesisUtterance(sentence.trim());
			utter.rate = rate;
			utter.pitch = pitch;
			utter.lang = 'en-US';
			// 选择语音
			const voices = window.speechSynthesis.getVoices();
			const found = voices.find(v => v.name === voiceName);
			if (found) utter.voice = found;
			
			utter.onboundary = (e) => {
				if (e.name === 'word' || e.charLength > 0) {
					const part = sentence.substring(0, e.charIndex + e.charLength);
					captionEl.textContent = (spoken + part).trim();
				}
			};
			utter.onend = () => {
				spoken += sentence + (pauseBetween ? ' ' : '');
				if (pauseBetween && !isLast) {
					setTimeout(resolve, 150); // 句间自然停顿
				} else {
					resolve();
				}
			};
			window.speechSynthesis.speak(utter);
		});
		
		(async () => {
			for (let i = 0; i < sentences.length; i++) {
				const s = sentences[i];
				if (!s.trim()) continue;
				await speakSentence(s, i === sentences.length - 1);
			}
		})();
	}
	
	// ---------- 回放与字幕（基于Whisper分段） ----------
	playbackWithCaptions(blob, segments, captionEl = null) {
		try {
			const audioEl = document.getElementById('playbackAudio');
			// 如果没有指定captionEl，使用默认的asrCaption
			if (!captionEl) {
				captionEl = document.getElementById('asrCaption');
			}
			audioEl.src = URL.createObjectURL(blob);
			audioEl.currentTime = 0;
			captionEl.textContent = '';
			
			// 监听播放时间，匹配分段显示
			const onTimeUpdate = () => {
				const t = audioEl.currentTime;
				const seg = segments.find(s => t >= (s.start || 0) && t <= (s.end || 0));
				if (seg) {
					captionEl.textContent = seg.text || '';
				}
			};
			audioEl.removeEventListener('timeupdate', audioEl._asrHandler || (()=>{}));
			audioEl._asrHandler = onTimeUpdate;
			audioEl.addEventListener('timeupdate', onTimeUpdate);
			
			audioEl.play().catch(()=>{});
		} catch (e) {
			console.warn('回放失败', e);
		}
	}
	
	// ---------- 在线高品质TTS ----------
	async populateEdgeVoices() {
		try {
			const res = await fetch('/api/voices');
			const voices = await res.json();
			const sel = document.getElementById('edgeVoiceSelect');
			if (Array.isArray(voices) && sel) {
				sel.innerHTML = voices.map(v => `<option value="${v.name}">${v.name} (${v.lang})</option>`).join('');
				const pick = voices.find(v => /Jenny|Guy/i.test(v.name)) || voices[0];
				if (pick) sel.value = pick.name;
			}
		} catch {}
	}
	
	async playOnlineTTS() {
		if (!this.currentScenario) {
			this.showError('请先选择或输入要朗读的文本！');
			return;
		}
		try {
			const voice = document.getElementById('edgeVoiceSelect')?.value || 'en-US-JennyNeural';
			const rate = parseFloat(document.getElementById('rateRange')?.value || '1.0');
			const pitch = parseFloat(document.getElementById('pitchRange')?.value || '1.0');
			
			// 创建带超时的 fetch 请求（60秒超时）
			const controller = new AbortController();
			const timeoutId = setTimeout(() => controller.abort(), 60000); // 60秒
			
			const resp = await fetch('/api/tts', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ text: this.currentScenario, voice, rate, pitch }),
				signal: controller.signal
			});
			
			clearTimeout(timeoutId);
			if (!resp.ok) {
				const err = await resp.json().catch(()=>({error: resp.statusText}));
				throw new Error(err.error || 'TTS 合成失败');
			}
			const blob = await resp.blob();
			const audioUrl = URL.createObjectURL(blob);
			const audioEl = document.getElementById('playbackAudio');
			const captionEl = document.getElementById('ttsCaption');
			audioEl.src = audioUrl;
			captionEl.textContent = '';
			// 句子级字幕按时长均分
			const sentences = this.currentScenario.match(/[^.!?]+[.!?]?/g) || [this.currentScenario];
			await audioEl.play();
			const dur = await new Promise(r => {
				if (!isFinite(audioEl.duration) || audioEl.duration === 0) {
					audioEl.onloadedmetadata = () => r(audioEl.duration);
				} else r(audioEl.duration);
			});
			const weights = sentences.map(s => Math.max(1, s.trim().length));
			const total = weights.reduce((a,b)=>a+b,0);
			const times = [];
			let acc = 0;
			for (let i=0;i<weights.length;i++) {
				const segDur = dur * (weights[i] / total);
				times.push([acc, acc + segDur]);
				acc += segDur;
			}
			const handler = () => {
				const t = audioEl.currentTime;
				for (let i=0;i<times.length;i++) {
					if (t >= times[i][0] && t <= times[i][1]) {
						captionEl.textContent = sentences[i].trim();
						break;
					}
				}
			};
			audioEl.removeEventListener('timeupdate', audioEl._edgeHandler || (()=>{}));
			audioEl._edgeHandler = handler;
			audioEl.addEventListener('timeupdate', handler);
		} catch (e) {
			console.error(e);
			// 遇到网络/403/服务异常时自动降级到本地TTS，避免中断授课
			try {
				if (e.name === 'AbortError') {
					this.showError('在线语音请求超时，已自动切换为本地朗读');
					this.speakTextNaturally(this.currentScenario, document.getElementById('ttsCaption'));
				} else if (e.message && (e.message.includes('Failed to fetch') || e.message.includes('NetworkError'))) {
					this.showError('网络连接失败，已自动切换为本地朗读');
					this.speakTextNaturally(this.currentScenario, document.getElementById('ttsCaption'));
				} else {
					this.speakTextNaturally(this.currentScenario, document.getElementById('ttsCaption'));
					setTimeout(() => {
						this.showError('在线语音失败，已自动切换为本地朗读');
					}, 0);
				}
			} catch {
				let errorMsg = '在线语音失败';
				if (e.name === 'AbortError') {
					errorMsg = '在线语音请求超时';
				} else if (e.message && (e.message.includes('Failed to fetch') || e.message.includes('NetworkError'))) {
					errorMsg = '网络连接失败，请检查网络连接';
				} else {
					errorMsg = '在线语音失败：' + (e.message || e);
				}
				this.showError(errorMsg);
			}
		}
	}
}

// 页面加载完成后初始化应用
let app;
document.addEventListener('DOMContentLoaded', () => {
    app = new EnglishCoach();
});