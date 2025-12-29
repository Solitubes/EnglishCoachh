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
        this.recordingTimeout = null; // 录音超时定时器
        this.maxRecordingDuration = 30000; // 最大录音时长30秒
        this.audioStream = null; // 音频流引用，用于清理
        this.ttsCache = new Map(); // TTS结果缓存
        this.scenariosCache = null; // 场景列表缓存
        this.cacheExpiry = 24 * 60 * 60 * 1000; // 缓存过期时间24小时
        
        this.initializeEventListeners();
        this.loadScenarios();
        this.loadChatHistory(); // 加载聊天历史
        // 初始化UI状态
        this.onModeChanged();
        // 稍后初始化TTS控件和侧边卡片（等DOM渲染完成）
        setTimeout(() => {
            this.ensureTTSControlsVisible();
            this.updateDailyProgress();
            this.updatePronunciationTips();
            this.updateVocabList();
            // 强制设置三个卡片固定在右侧
            this.fixSideCardsPosition();
        }, 150);
        
        // 监听窗口大小变化，确保卡片位置正确
        window.addEventListener('resize', () => {
            this.fixSideCardsPosition();
        });
        
        // 页面卸载前保存聊天历史
        window.addEventListener('beforeunload', () => {
            this.saveChatHistory();
        });
        
        // 页面可见性变化时处理录音
        document.addEventListener('visibilitychange', () => {
            if (document.hidden && this.isRecording) {
                this.stopRecording();
                this.showError('页面切换到后台，录音已停止');
            }
        });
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

        // 清空练习历史按钮
        const clearHistoryBtn = document.getElementById('clearHistoryBtn');
        if (clearHistoryBtn) {
            clearHistoryBtn.addEventListener('click', () => {
                if (confirm('确定要清空本机的练习记录吗？此操作无法恢复。')) {
                    this.clearPracticeHistory();
                }
            });
        }
		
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

        // 更新侧边卡片
        this.updatePronunciationTips();
        this.updateVocabList();
	}
    
    async loadScenarios() {
        try {
            // 尝试从缓存加载
            const cached = this.getCachedData('scenarios');
            if (cached) {
                this.displayScenarios(cached);
                // 后台更新缓存
                this.fetchAndCacheScenarios();
                return;
            }
            
            await this.fetchAndCacheScenarios();
        } catch (error) {
            console.error('加载情景失败:', error);
            this.logError('loadScenarios', error);
            this.showError('无法加载练习情景，请刷新页面重试');
        }
    }
    
    async fetchAndCacheScenarios() {
        const response = await fetch('/api/scenarios');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const scenarios = await response.json();
        this.setCachedData('scenarios', scenarios);
        this.displayScenarios(scenarios);
    }
    
    // 缓存工具方法
    getCachedData(key) {
        try {
            const item = localStorage.getItem(`cache_${key}`);
            if (!item) return null;
            const { data, timestamp } = JSON.parse(item);
            if (Date.now() - timestamp > this.cacheExpiry) {
                localStorage.removeItem(`cache_${key}`);
                return null;
            }
            return data;
        } catch (e) {
            console.warn('读取缓存失败:', e);
            return null;
        }
    }
    
    setCachedData(key, data) {
        try {
            localStorage.setItem(`cache_${key}`, JSON.stringify({
                data,
                timestamp: Date.now()
            }));
        } catch (e) {
            console.warn('保存缓存失败:', e);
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

        // 更新侧边卡片
        this.updatePronunciationTips();
        this.updateVocabList();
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
        
        // 防止重复录音
        if (this.isRecording) {
            this.showError('正在录音中，请先停止当前录音');
            return;
        }
        
        try {
            // 清理之前的流
            this.cleanupAudioStream();
            
            const stream = await navigator.mediaDevices.getUserMedia({ 
                audio: {
                    channelCount: 1,
                    sampleRate: 16000,
                    sampleSize: 16,
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                } 
            });
            
            this.audioStream = stream; // 保存引用
            
            // 检测支持的MIME类型
            let mimeType = 'audio/webm;codecs=opus';
            if (!MediaRecorder.isTypeSupported(mimeType)) {
                mimeType = 'audio/webm';
                if (!MediaRecorder.isTypeSupported(mimeType)) {
                    mimeType = 'audio/mp4';
                }
            }
            
            this.mediaRecorder = new MediaRecorder(stream, { 
                mimeType: mimeType,
                audioBitsPerSecond: 128000
            });
            this.audioChunks = [];
            
            // 错误处理
            this.mediaRecorder.onerror = (event) => {
                console.error('MediaRecorder错误:', event);
                this.logError('MediaRecorder', event);
                this.stopRecording();
                this.showError('录音过程中发生错误，请重试');
            };
            
            this.mediaRecorder.ondataavailable = (event) => {
                if (event.data && event.data.size > 0) {
                    this.audioChunks.push(event.data);
                }
            };
            
            this.mediaRecorder.onstop = () => {
				this.processRecording();
                this.cleanupAudioStream();
            };
            
            // 设置最大录音时长
            this.recordingTimeout = setTimeout(() => {
                if (this.isRecording) {
                    this.stopRecording();
                    this.showError('录音时长已达上限（30秒），已自动停止');
                }
            }, this.maxRecordingDuration);
            
            this.mediaRecorder.start(100); // 每100ms收集一次数据
            this.isRecording = true;
            
            this.updateUIForRecording(true);
            
        } catch (error) {
            console.error('录音失败:', error);
            this.logError('startRecording', error);
            let errorMsg = '无法访问麦克风';
            if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
                errorMsg = '麦克风权限被拒绝，请在浏览器设置中允许麦克风访问';
            } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
                errorMsg = '未检测到麦克风设备，请检查设备连接';
            } else if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
                errorMsg = '麦克风被其他应用占用，请关闭其他应用后重试';
            }
            this.showError(errorMsg);
            this.cleanupAudioStream();
        }
    }
    
    cleanupAudioStream() {
        if (this.audioStream) {
            this.audioStream.getTracks().forEach(track => {
                track.stop();
                track.enabled = false;
            });
            this.audioStream = null;
        }
        if (this.recordingTimeout) {
            clearTimeout(this.recordingTimeout);
            this.recordingTimeout = null;
        }
    }
    
    stopRecording() {
        if (this.mediaRecorder && this.isRecording) {
            try {
                if (this.mediaRecorder.state === 'recording') {
            this.mediaRecorder.stop();
                }
            } catch (e) {
                console.error('停止录音失败:', e);
                this.logError('stopRecording', e);
            }
            this.isRecording = false;
            if (this.recordingTimeout) {
                clearTimeout(this.recordingTimeout);
                this.recordingTimeout = null;
            }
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
		messageDiv.setAttribute('role', 'log');
		messageDiv.setAttribute('aria-label', `${sender === 'user' ? '用户' : '系统'}消息`);
		
		const timeStr = timestamp.toLocaleTimeString('zh-CN', { 
			hour: '2-digit', 
			minute: '2-digit' 
		});
		
		const avatarText = sender === 'user' ? '我' : 'AI';
		
		messageDiv.innerHTML = `
			<div class="chat-avatar" aria-hidden="true">${avatarText}</div>
			<div class="chat-bubble-wrapper">
				<div class="chat-bubble" role="text">${this.escapeHtml(text)}</div>
				<div class="chat-message-time" aria-label="消息时间">${timeStr}</div>
			</div>
		`;
		
		chatMessages.appendChild(messageDiv);
		
		// 滚动到底部
		chatMessages.scrollTop = chatMessages.scrollHeight;
		
		// 保存到历史记录
		this.saveChatMessage(sender, text, timestamp);
	}
	
	// 保存单条聊天消息
	saveChatMessage(sender, text, timestamp) {
		try {
			const history = this.getChatHistory();
			history.push({
				sender,
				text,
				timestamp: timestamp.getTime()
			});
			// 限制历史记录数量（最多保存100条）
			if (history.length > 100) {
				history.shift();
			}
			localStorage.setItem('chatHistory', JSON.stringify(history));
		} catch (e) {
			console.warn('保存聊天消息失败:', e);
		}
	}
	
	// 加载聊天历史
	loadChatHistory() {
		try {
			const history = this.getChatHistory();
			if (history.length === 0) return;
			
			// 只在对话模式下恢复历史
			if (this.mode === 'dialog') {
				const chatMessages = document.getElementById('chatMessages');
				if (chatMessages) {
					chatMessages.innerHTML = ''; // 清空欢迎消息
					history.forEach(msg => {
						this.addChatMessage(
							msg.sender,
							msg.text,
							new Date(msg.timestamp)
						);
					});
				}
			}
		} catch (e) {
			console.warn('加载聊天历史失败:', e);
		}
	}
	
	// 获取聊天历史
	getChatHistory() {
		try {
			const stored = localStorage.getItem('chatHistory');
			return stored ? JSON.parse(stored) : [];
		} catch (e) {
			return [];
		}
	}
	
	// 保存聊天历史（在模式切换或页面卸载时）
	saveChatHistory() {
		// 已在addChatMessage中实时保存，这里可以用于批量保存
	}
	
	// 清空聊天历史
	clearChatHistory() {
		try {
			localStorage.removeItem('chatHistory');
			const chatMessages = document.getElementById('chatMessages');
			if (chatMessages) {
				chatMessages.innerHTML = '';
			}
		} catch (e) {
			console.warn('清空聊天历史失败:', e);
		}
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

        // 记录练习历史（仅在非对话模式下）
        if (this.mode !== 'dialog') {
            this.savePracticeHistory({
                timestamp: Date.now(),
                score: result.overall_score,
                mode: this.mode,
                // 尝试从当前文本截取前30个字符作为标题
                title: (this.currentScenario || '').slice(0, 30) || (this.mode === 'read' ? '示例朗读' : '跟读矫正'),
                duration: result.audio_duration || 0
            });
            this.renderPracticeHistory();
        }

        // 生成下一步练习建议
        this.updateNextSuggestion(result.overall_score, this.mode);
        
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

        // 首次加载时渲染历史记录
        this.renderPracticeHistory();
        
        // 滚动到结果区域
        document.getElementById('resultSection').scrollIntoView({ 
            behavior: 'smooth',
            block: 'start'
        });
    }

    // 保存练习记录到本地（localStorage）
    savePracticeHistory(entry) {
        try {
            const history = this.getPracticeHistory();
            history.push(entry);
            // 只保留最近30条
            if (history.length > 30) {
                history.splice(0, history.length - 30);
            }
            localStorage.setItem('practiceHistory', JSON.stringify(history));
        } catch (e) {
            console.warn('保存练习记录失败:', e);
        }
    }

    // 读取练习历史
    getPracticeHistory() {
        try {
            const stored = localStorage.getItem('practiceHistory');
            return stored ? JSON.parse(stored) : [];
        } catch (e) {
            return [];
        }
    }

    // 渲染练习历史列表
    renderPracticeHistory() {
        const listEl = document.getElementById('historyList');
        if (!listEl) return;

        const history = this.getPracticeHistory().slice().reverse(); // 最近的排前面

        if (history.length === 0) {
            listEl.innerHTML = '<div class="history-item"><div class="history-item-main"><span class="history-item-title">暂无练习记录</span><span class="history-item-time">完成一次评估后，将自动出现在这里</span></div></div>';
            return;
        }

        listEl.innerHTML = history.map(item => {
            const date = new Date(item.timestamp);
            const timeStr = date.toLocaleString('zh-CN', {
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit'
            });
            let scoreClass = 'medium';
            if (item.score < 60) scoreClass = 'low';
            else if (item.score >= 85) scoreClass = 'high';

            const modeText = item.mode === 'read' ? '示例朗读' : (item.mode === 'shadow' ? '跟读矫正' : '对话练习');

            return `
                <div class="history-item">
                    <div class="history-item-main">
                        <span class="history-item-title">${this.escapeHtml(item.title || modeText)}</span>
                        <span class="history-item-time">${timeStr}</span>
                    </div>
                    <div class="history-item-score ${scoreClass}">${item.score}</div>
                    <div class="history-item-mode">
                        <div>${modeText}</div>
                        <div>${(item.duration || 0).toFixed(1)}s</div>
                    </div>
                </div>
            `;
        }).join('');
    }

    // 清空练习历史
    clearPracticeHistory() {
        try {
            localStorage.removeItem('practiceHistory');
            this.renderPracticeHistory();
            this.updateDailyProgress();
        } catch (e) {
            console.warn('清空练习记录失败:', e);
        }
    }

    // 根据分数和模式生成下一步练习建议
    updateNextSuggestion(score, mode) {
        const suggestionEl = document.getElementById('nextSuggestion');
        if (!suggestionEl) return;

        let title = '下一步练习建议';
        let text = '';

        const modeText = mode === 'read' ? '示例朗读' : (mode === 'shadow' ? '跟读矫正' : '对话练习');

        if (score < 60) {
            text = `当前综合评分为 ${score} 分，建议先多做几次「${modeText}」练习，放慢朗读速度，确保每个单词发音清晰。
如果跟读矫正模式压力较大，可以先在示例朗读模式下多听几遍，再进行录音。`;
        } else if (score < 85) {
            text = `当前综合评分为 ${score} 分，已经具备不错的基础。建议继续在「跟读矫正」模式下练习同一段文本 2~3 次，
留意系统给出的具体反馈（如连读、弱读等），然后尝试更换一个稍微更难的情景进行挑战。`;
        } else {
            text = `当前综合评分为 ${score} 分，表现非常出色！可以尝试：
1）切换到更高级别的情景进行朗读或跟读；
2）进入「对话练习」模式，与 AI 进行多轮口语交流，巩固表达能力。`;
        }

        suggestionEl.innerHTML = `
            <div>
                <div class="next-suggestion-title">${title}</div>
                <div class="next-suggestion-text">${this.escapeHtml(text)}</div>
            </div>
        `;
    }

    // ------- 今日练习进度（基于 practiceHistory） -------
    updateDailyProgress() {
        const fill = document.getElementById('dailyProgressFill');
        const textEl = document.getElementById('dailyProgressText');
        if (!fill || !textEl) return;
        
        // 更新后重新计算位置，避免遮挡
        setTimeout(() => this.fixSideCardsPosition(), 100);

        const history = this.getPracticeHistory();
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayStart = today.getTime();
        const tomorrowStart = todayStart + 24 * 60 * 60 * 1000;

        const todayRecords = history.filter(item => {
            const t = item.timestamp || 0;
            return t >= todayStart && t < tomorrowStart && item.mode !== 'dialog';
        });

        const target = 5; // 目标：每天5次评估
        const count = todayRecords.length;
        const progress = Math.max(0, Math.min(100, (count / target) * 100));
        fill.style.width = `${progress}%`;

        if (count === 0) {
            textEl.textContent = '今天还没有完成任何评估练习，先完成一次吧！';
        } else if (count < target) {
            textEl.textContent = `今天已完成 ${count} 次评估练习，目标是 ${target} 次，加油！`;
        } else {
            textEl.textContent = `太棒了！今天已完成 ${count} 次评估练习，已经超额完成目标！`;
        }
    }

    // ------- 发音小贴士：根据当前文本中的特征给提示 -------
    updatePronunciationTips() {
        const tipsList = document.getElementById('tipsList');
        if (!tipsList) return;

        const text = (this.currentScenario || '').toLowerCase();
        
        // 更新后重新计算位置，避免遮挡
        setTimeout(() => this.fixSideCardsPosition(), 100);
        if (!text.trim()) {
            tipsList.innerHTML = '<li>选择一个情景或输入文本后，这里会给出针对性的发音小建议。</li>';
            return;
        }

        const tips = [];

        if (/[a-z]r[a-z]/.test(text)) {
            tips.push('遇到包含 r 的单词（如 car, teacher）时，舌尖稍微卷起，避免发成汉语的「儿」。');
        }
        if (/\bth/.test(text) || /th\b/.test(text)) {
            tips.push('th 发音时，舌尖轻轻顶住上排牙齿再送气，例如 think / this，注意不要发成 s 或 z。');
        }
        if (/\b[l][a-z]*\b/.test(text) && /\b[r][a-z]*\b/.test(text)) {
            tips.push('包含 l 和 r 的句子时，可以对比练习：l 舌尖抵上齿龈，r 稍微卷舌，避免混淆。');
        }
        if (/\b(can|could|would|should|have|has|had)\b/.test(text)) {
            tips.push('句子中功能词（can, have, would 等）常常弱读，不要每个词都同样用力，可以让语流更自然。');
        }
        if (/[a-z]['’][a-z]/.test(text)) {
            tips.push('缩写形式（I\'m, don\'t, it\'s）要整体连读，注意不要逐个拼读字母。');
        }

        if (tips.length === 0) {
            tips.push('朗读句子时，尝试在关键信息（名词、动词、形容词）上稍微加重，句子会更有节奏感。');
            tips.push('一句话不要平均用力，从头到尾读成「一条直线」，可以在逗号和句号处做自然停顿。');
        }

        tipsList.innerHTML = tips.map(t => `<li>${this.escapeHtml(t)}</li>`).join('');
    }

    // ------- 当前文本重点词/生词列表（简单规则） -------
    updateVocabList() {
        const vocabList = document.getElementById('vocabList');
        if (!vocabList) return;

        const text = (this.currentScenario || '').toLowerCase();
        
        // 更新后重新计算位置，避免遮挡
        setTimeout(() => this.fixSideCardsPosition(), 100);
        if (!text.trim()) {
            vocabList.innerHTML = '<li>选择情景或输入文本后，这里会自动提取一些较长或较少见的单词，便于你重点记忆。</li>';
            return;
        }

        // 只保留字母和空格
        const cleaned = text.replace(/[^a-zA-Z\s']/g, ' ');
        const words = cleaned.split(/\s+/).filter(w => w.length >= 5);

        if (words.length === 0) {
            vocabList.innerHTML = '<li>当前文本中没有明显的长单词，可以专注于整体语调和连读。</li>';
            return;
        }

        // 统计词频
        const freq = {};
        words.forEach(w => {
            const key = w.replace(/^'+|'+$/g, '');
            if (!key) return;
            freq[key] = (freq[key] || 0) + 1;
        });

        // 排序：先按长度，再按出现次数（少的优先）
        const uniqueWords = Object.keys(freq)
            .sort((a, b) => {
                if (b.length !== a.length) return b.length - a.length;
                return freq[a] - freq[b];
            })
            .slice(0, 6); // 取前6个

        vocabList.innerHTML = uniqueWords.map(word => {
            const count = freq[word];
            return `<li><strong>${this.escapeHtml(word)}</strong>（出现 ${count} 次）— 建议查阅词典，注意发音与用法。</li>`;
        }).join('');
    }
    
    hideResults() {
        document.getElementById('resultSection').style.display = 'none';
        document.getElementById('textComparison').classList.add('hidden');
    }
    
    showLoading(show) {
        document.getElementById('loading').style.display = show ? 'block' : 'none';
    }
    
    showError(message) {
        // 记录错误日志
        this.logError('showError', new Error(message));
        
        // 使用更优雅的错误提示
        const errorDiv = document.createElement('div');
        errorDiv.className = 'error-toast';
        errorDiv.setAttribute('role', 'alert');
        errorDiv.setAttribute('aria-live', 'assertive');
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
    
    // 错误日志记录
    logError(context, error) {
        const errorLog = {
            context,
            message: error.message || String(error),
            stack: error.stack,
            timestamp: new Date().toISOString(),
            userAgent: navigator.userAgent,
            url: window.location.href
        };
        
        // 控制台输出
        console.error(`[${context}]`, error);
        
        // 保存到localStorage（最多保存50条）
        try {
            const logs = this.getErrorLogs();
            logs.push(errorLog);
            if (logs.length > 50) {
                logs.shift();
            }
            localStorage.setItem('errorLogs', JSON.stringify(logs));
        } catch (e) {
            console.warn('保存错误日志失败:', e);
        }
    }
    
    // 获取错误日志
    getErrorLogs() {
        try {
            const stored = localStorage.getItem('errorLogs');
            return stored ? JSON.parse(stored) : [];
        } catch (e) {
            return [];
        }
    }
    
    // 清空错误日志
    clearErrorLogs() {
        try {
            localStorage.removeItem('errorLogs');
        } catch (e) {
            console.warn('清空错误日志失败:', e);
        }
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
	
	// 强制设置侧边卡片固定在右侧，并防止遮挡
	fixSideCardsPosition() {
		const cards = ['tipsCard', 'dailyProgressCard', 'vocabCard'];
		const basePositions = [150, 330, 510];
		const minSpacing = 180; // 卡片之间的最小间距
		
		cards.forEach((cardId, index) => {
			const card = document.getElementById(cardId);
			if (card) {
				// 强制设置样式，确保固定在右侧
				card.style.position = 'fixed';
				card.style.right = '40px';
				card.style.width = '320px';
				card.style.zIndex = '9999';
				card.style.left = 'auto';
				card.style.margin = '0';
				card.style.transform = 'none';
				// 确保不在任何容器内影响定位
				card.style.float = 'none';
				card.style.clear = 'both';
				
				// 计算动态位置，确保卡片之间有足够间距
				let topPosition = basePositions[index];
				if (index > 0) {
					// 获取上一个卡片的高度
					const prevCard = document.getElementById(cards[index - 1]);
					if (prevCard) {
						const prevRect = prevCard.getBoundingClientRect();
						const prevBottom = prevRect.bottom;
						// 确保当前卡片在上一个卡片下方至少 minSpacing 像素
						topPosition = Math.max(basePositions[index], prevBottom + 20);
					}
				}
				
				card.style.top = `${topPosition}px`;
				
				// 限制卡片最大高度，避免遮挡过多内容
				card.style.maxHeight = '160px';
				card.style.overflowY = 'auto';
				
				// 调试：检查计算样式
				const computedStyle = window.getComputedStyle(card);
				if (computedStyle.position !== 'fixed' || computedStyle.right !== '40px') {
					console.warn(`警告: ${cardId} 的定位可能被覆盖`, {
						position: computedStyle.position,
						right: computedStyle.right,
						left: computedStyle.left
					});
				}
			} else {
				console.warn(`未找到元素: ${cardId}`);
			}
		});
	}
}

// 页面加载完成后初始化应用
let app;
document.addEventListener('DOMContentLoaded', () => {
    app = new EnglishCoach();
});