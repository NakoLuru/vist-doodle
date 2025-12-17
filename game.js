// Q-Learning Agent 类
class QLearningAgent {
    constructor(name, color) {
        this.name = name;
        this.color = color;
        this.qTable = {}; // Q表
        this.learningRate = 0.1; // 学习率
        this.discountFactor = 0.95; // 折扣因子
        this.epsilon = 0.3; // 探索率
        this.minEpsilon = 0.01; // 最小探索率
        this.epsilonDecay = 0.995; // 探索率衰减

        // 动作空间
        this.actions = [
            'up', 'down', 'left', 'right', // 移动
            'attack', 'defend', 'stay' // 战斗动作
        ];

        // 游戏状态
        this.reset();
    }

    reset() {
        this.x = 0;
        this.y = 0;
        this.hp = 100;
        this.maxHp = 100;
        this.isDefending = false;
        this.lastAction = 'stay';
    }

    // 获取状态的字符串表示（用于Q表索引）
    getStateKey(state) {
        return JSON.stringify({
            selfX: Math.floor(state.selfX / 50),
            selfY: Math.floor(state.selfY / 50),
            selfHp: Math.floor(state.selfHp / 20),
            opponentX: Math.floor(state.opponentX / 50),
            opponentY: Math.floor(state.opponentY / 50),
            opponentHp: Math.floor(state.opponentHp / 20),
            distance: Math.floor(state.distance / 50)
        });
    }

    // 获取状态的Q值
    getQValue(state, action) {
        const key = this.getStateKey(state);
        if (!this.qTable[key]) {
            this.qTable[key] = {};
            this.actions.forEach(a => this.qTable[key][a] = 0);
        }
        return this.qTable[key][action];
    }

    // 获取最佳动作
    getBestAction(state) {
        let maxQ = -Infinity;
        let bestAction = this.actions[0];

        for (let action of this.actions) {
            const q = this.getQValue(state, action);
            if (q > maxQ) {
                maxQ = q;
                bestAction = action;
            }
        }
        return bestAction;
    }

    // 选择动作（epsilon-greedy策略）
    chooseAction(state) {
        if (Math.random() < this.epsilon) {
            // 探索：随机选择动作
            return this.actions[Math.floor(Math.random() * this.actions.length)];
        } else {
            // 利用：选择最佳动作
            return this.getBestAction(state);
        }
    }

    // 更新Q值
    updateQValue(state, action, reward, nextState) {
        const currentQ = this.getQValue(state, action);
        const maxNextQ = Math.max(...this.actions.map(a => this.getQValue(nextState, a)));
        const newQ = currentQ + this.learningRate * (reward + this.discountFactor * maxNextQ - currentQ);

        const key = this.getStateKey(state);
        this.qTable[key][action] = newQ;
    }

    // 衰减探索率
    decayEpsilon() {
        this.epsilon = Math.max(this.minEpsilon, this.epsilon * this.epsilonDecay);
    }
}

// 游戏环境
class GameEnvironment {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.gridSize = 10;
        this.cellSize = 60;

        // 设置canvas大小
        this.canvas.width = this.cellSize * this.gridSize;
        this.canvas.height = this.cellSize * this.gridSize;

        // 创建两个AI玩家
        this.player1 = new QLearningAgent('Player 1', '#ff6b6b');
        this.player2 = new QLearningAgent('Player 2', '#4ecdc4');

        // 游戏统计
        this.episode = 0;
        this.player1Wins = 0;
        this.player2Wins = 0;
        this.draws = 0;
        this.maxSteps = 100; // 每回合最大步数
        this.currentStep = 0;

        // 游戏状态
        this.isRunning = false;
        this.isTraining = false;
        this.speed = 100; // ms
        this.gameInterval = null;

        this.resetPositions();
    }

    resetPositions() {
        // 随机初始位置
        this.player1.reset();
        this.player1.x = Math.floor(Math.random() * 3) * this.cellSize;
        this.player1.y = Math.floor(Math.random() * this.gridSize) * this.cellSize;

        this.player2.reset();
        this.player2.x = (this.gridSize - 1 - Math.floor(Math.random() * 3)) * this.cellSize;
        this.player2.y = Math.floor(Math.random() * this.gridSize) * this.cellSize;

        this.currentStep = 0;
    }

    // 获取玩家状态
    getState(player, opponent) {
        const distance = Math.sqrt(
            Math.pow(player.x - opponent.x, 2) +
            Math.pow(player.y - opponent.y, 2)
        );

        return {
            selfX: player.x,
            selfY: player.y,
            selfHp: player.hp,
            opponentX: opponent.x,
            opponentY: opponent.y,
            opponentHp: opponent.hp,
            distance: distance
        };
    }

    // 执行动作
    executeAction(player, action) {
        player.lastAction = action;
        player.isDefending = false;

        const oldX = player.x;
        const oldY = player.y;

        switch(action) {
            case 'up':
                player.y = Math.max(0, player.y - this.cellSize);
                break;
            case 'down':
                player.y = Math.min((this.gridSize - 1) * this.cellSize, player.y + this.cellSize);
                break;
            case 'left':
                player.x = Math.max(0, player.x - this.cellSize);
                break;
            case 'right':
                player.x = Math.min((this.gridSize - 1) * this.cellSize, player.x + this.cellSize);
                break;
            case 'defend':
                player.isDefending = true;
                break;
            case 'attack':
                // 攻击在下一步处理
                break;
            case 'stay':
                // 待机
                break;
        }
    }

    // 计算奖励和处理战斗
    calculateRewards() {
        let reward1 = 0;
        let reward2 = 0;

        const distance = Math.sqrt(
            Math.pow(this.player1.x - this.player2.x, 2) +
            Math.pow(this.player1.y - this.player2.y, 2)
        );

        // 攻击判定（距离小于1.5个格子）
        if (distance < this.cellSize * 1.5) {
            if (this.player1.lastAction === 'attack') {
                const damage = this.player2.isDefending ? 5 : 15;
                this.player2.hp = Math.max(0, this.player2.hp - damage);
                reward1 += damage; // 攻击命中奖励
                reward2 -= damage; // 受伤惩罚

                if (this.player2.hp === 0) {
                    reward1 += 100; // 击败对手大奖励
                }
            }

            if (this.player2.lastAction === 'attack') {
                const damage = this.player1.isDefending ? 5 : 15;
                this.player1.hp = Math.max(0, this.player1.hp - damage);
                reward2 += damage;
                reward1 -= damage;

                if (this.player1.hp === 0) {
                    reward2 += 100;
                }
            }

            // 近距离防御获得小奖励
            if (this.player1.isDefending) reward1 += 2;
            if (this.player2.isDefending) reward2 += 2;
        } else {
            // 距离太远时鼓励靠近
            reward1 -= distance / 100;
            reward2 -= distance / 100;
        }

        // 生存奖励
        reward1 += 0.1;
        reward2 += 0.1;

        return [reward1, reward2];
    }

    // 检查游戏是否结束
    isGameOver() {
        return this.player1.hp <= 0 || this.player2.hp <= 0 || this.currentStep >= this.maxSteps;
    }

    // 游戏步进
    step() {
        if (this.isGameOver()) {
            this.endEpisode();
            return;
        }

        this.currentStep++;

        // 获取当前状态
        const state1 = this.getState(this.player1, this.player2);
        const state2 = this.getState(this.player2, this.player1);

        // 选择动作
        const action1 = this.player1.chooseAction(state1);
        const action2 = this.player2.chooseAction(state2);

        // 执行动作
        this.executeAction(this.player1, action1);
        this.executeAction(this.player2, action2);

        // 计算奖励
        const [reward1, reward2] = this.calculateRewards();

        // 获取新状态
        const nextState1 = this.getState(this.player1, this.player2);
        const nextState2 = this.getState(this.player2, this.player1);

        // 更新Q值（仅在训练模式）
        if (this.isTraining) {
            this.player1.updateQValue(state1, action1, reward1, nextState1);
            this.player2.updateQValue(state2, action2, reward2, nextState2);
        }

        // 绘制
        this.draw();
        this.updateUI();
    }

    // 结束回合
    endEpisode() {
        this.episode++;

        // 统计胜负
        if (this.player1.hp > this.player2.hp) {
            this.player1Wins++;
            this.addLog(`🏆 第 ${this.episode} 回合：玩家1 获胜！`);
        } else if (this.player2.hp > this.player1.hp) {
            this.player2Wins++;
            this.addLog(`🏆 第 ${this.episode} 回合：玩家2 获胜！`);
        } else {
            this.draws++;
            this.addLog(`🤝 第 ${this.episode} 回合：平局！`);
        }

        // 衰减探索率
        if (this.isTraining) {
            this.player1.decayEpsilon();
            this.player2.decayEpsilon();
        }

        // 重置游戏
        this.resetPositions();

        // 如果不是训练模式，停止游戏
        if (!this.isTraining) {
            this.stop();
        }

        this.updateStats();
    }

    // 绘制游戏
    draw() {
        const ctx = this.ctx;
        const cellSize = this.cellSize;

        // 清空画布
        ctx.fillStyle = '#f0f0f0';
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // 绘制网格
        ctx.strokeStyle = '#ddd';
        ctx.lineWidth = 1;
        for (let i = 0; i <= this.gridSize; i++) {
            ctx.beginPath();
            ctx.moveTo(i * cellSize, 0);
            ctx.lineTo(i * cellSize, this.canvas.height);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(0, i * cellSize);
            ctx.lineTo(this.canvas.width, i * cellSize);
            ctx.stroke();
        }

        // 绘制攻击范围
        const attackRange = cellSize * 1.5;
        const distance = Math.sqrt(
            Math.pow(this.player1.x - this.player2.x, 2) +
            Math.pow(this.player1.y - this.player2.y, 2)
        );

        if (distance < attackRange) {
            ctx.fillStyle = 'rgba(255, 0, 0, 0.1)';
            ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        }

        // 绘制玩家1
        this.drawPlayer(this.player1, cellSize);

        // 绘制玩家2
        this.drawPlayer(this.player2, cellSize);
    }

    drawPlayer(player, cellSize) {
        const ctx = this.ctx;
        const centerX = player.x + cellSize / 2;
        const centerY = player.y + cellSize / 2;
        const radius = cellSize / 3;

        // 防御光环
        if (player.isDefending) {
            ctx.strokeStyle = player.color;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(centerX, centerY, radius + 10, 0, Math.PI * 2);
            ctx.stroke();
        }

        // 攻击动画
        if (player.lastAction === 'attack') {
            ctx.strokeStyle = player.color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(centerX, centerY, radius + 15, 0, Math.PI * 2);
            ctx.stroke();
        }

        // 绘制身体
        ctx.fillStyle = player.color;
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.fill();

        // 绘制眼睛
        ctx.fillStyle = 'white';
        ctx.beginPath();
        ctx.arc(centerX - 8, centerY - 5, 5, 0, Math.PI * 2);
        ctx.arc(centerX + 8, centerY - 5, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'black';
        ctx.beginPath();
        ctx.arc(centerX - 8, centerY - 5, 2, 0, Math.PI * 2);
        ctx.arc(centerX + 8, centerY - 5, 2, 0, Math.PI * 2);
        ctx.fill();

        // 绘制HP条
        const hpBarWidth = cellSize - 10;
        const hpBarHeight = 5;
        const hpBarX = player.x + 5;
        const hpBarY = player.y + cellSize - 10;

        ctx.fillStyle = '#333';
        ctx.fillRect(hpBarX, hpBarY, hpBarWidth, hpBarHeight);

        const hpPercent = player.hp / player.maxHp;
        ctx.fillStyle = hpPercent > 0.5 ? '#4ade80' : hpPercent > 0.2 ? '#fbbf24' : '#ef4444';
        ctx.fillRect(hpBarX, hpBarY, hpBarWidth * hpPercent, hpBarHeight);
    }

    // 更新UI
    updateUI() {
        // 玩家1信息
        document.getElementById('p1-hp').textContent = Math.round(this.player1.hp);
        document.getElementById('p1-hp-bar').style.width = (this.player1.hp / this.player1.maxHp * 100) + '%';
        document.getElementById('p1-hp-bar').textContent = Math.round(this.player1.hp);
        document.getElementById('p1-pos').textContent = `(${this.player1.x / this.cellSize}, ${this.player1.y / this.cellSize})`;
        document.getElementById('p1-action').textContent = this.getActionText(this.player1.lastAction);

        // 玩家2信息
        document.getElementById('p2-hp').textContent = Math.round(this.player2.hp);
        document.getElementById('p2-hp-bar').style.width = (this.player2.hp / this.player2.maxHp * 100) + '%';
        document.getElementById('p2-hp-bar').textContent = Math.round(this.player2.hp);
        document.getElementById('p2-pos').textContent = `(${this.player2.x / this.cellSize}, ${this.player2.y / this.cellSize})`;
        document.getElementById('p2-action').textContent = this.getActionText(this.player2.lastAction);
    }

    updateStats() {
        const total = this.episode;
        document.getElementById('episode').textContent = total;
        document.getElementById('p1-wins').textContent = total > 0 ? ((this.player1Wins / total) * 100).toFixed(1) : 0;
        document.getElementById('p2-wins').textContent = total > 0 ? ((this.player2Wins / total) * 100).toFixed(1) : 0;
        document.getElementById('draws').textContent = total > 0 ? ((this.draws / total) * 100).toFixed(1) : 0;
    }

    getActionText(action) {
        const actionMap = {
            'up': '⬆️ 向上',
            'down': '⬇️ 向下',
            'left': '⬅️ 向左',
            'right': '➡️ 向右',
            'attack': '⚔️ 攻击',
            'defend': '🛡️ 防御',
            'stay': '⏸️ 待机'
        };
        return actionMap[action] || action;
    }

    addLog(message) {
        const logDiv = document.getElementById('game-log');
        const logItem = document.createElement('div');
        logItem.className = 'log-item';
        logItem.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
        logDiv.insertBefore(logItem, logDiv.firstChild);

        // 限制日志数量
        while (logDiv.children.length > 50) {
            logDiv.removeChild(logDiv.lastChild);
        }
    }

    start() {
        if (this.isRunning) return;

        this.isRunning = true;
        this.isTraining = false;
        this.addLog('🎮 开始对战...');

        this.gameInterval = setInterval(() => {
            this.step();
        }, this.speed);
    }

    startTraining() {
        if (this.isRunning) return;

        this.isRunning = true;
        this.isTraining = true;
        this.addLog('🎓 开始训练模式...');

        this.gameInterval = setInterval(() => {
            this.step();
        }, this.speed);
    }

    stop() {
        this.isRunning = false;
        if (this.gameInterval) {
            clearInterval(this.gameInterval);
            this.gameInterval = null;
        }
    }

    reset() {
        this.stop();
        this.episode = 0;
        this.player1Wins = 0;
        this.player2Wins = 0;
        this.draws = 0;
        this.player1 = new QLearningAgent('Player 1', '#ff6b6b');
        this.player2 = new QLearningAgent('Player 2', '#4ecdc4');
        this.resetPositions();
        this.draw();
        this.updateUI();
        this.updateStats();
        this.addLog('🔄 游戏已重置');

        // 清空日志
        const logDiv = document.getElementById('game-log');
        logDiv.innerHTML = '<div class="log-item">等待开始...</div>';
    }

    setSpeed(speed) {
        this.speed = speed;
        if (this.isRunning) {
            this.stop();
            if (this.isTraining) {
                this.startTraining();
            } else {
                this.start();
            }
        }
    }
}

// 全局游戏实例
let game;

// 初始化游戏
window.onload = function() {
    game = new GameEnvironment();
    game.draw();
    game.updateUI();
    game.updateStats();
};

// 控制函数
function startGame() {
    game.start();
}

function startTraining() {
    game.startTraining();
}

function resetGame() {
    game.reset();
}

function toggleSpeed() {
    const speeds = [
        { value: 500, text: '慢速' },
        { value: 100, text: '正常' },
        { value: 10, text: '快速' },
        { value: 1, text: '极速' }
    ];

    const currentIndex = speeds.findIndex(s => s.value === game.speed);
    const nextIndex = (currentIndex + 1) % speeds.length;

    game.setSpeed(speeds[nextIndex].value);
    document.getElementById('speed-text').textContent = speeds[nextIndex].text;
}
