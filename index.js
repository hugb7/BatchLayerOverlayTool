try {
    // 1. 中文字典映射转义 (默认使用第 0 个预设，如果后续需切换可在这做下拉菜单逻辑)
    let currentPreset = 预设[0].坐标;
    let baseConfigs = currentPreset.map(item => ({
        x: item.横轴,
        y: item.纵轴,
        scale: item.缩放,
        angle: item.旋转
    }));

    // 2. 动态生成 Canvas DOM
    const gridContainer = document.querySelector('.grid-container');
    const selectPreset = document.getElementById('select_preset');
    for (let i = 0; i < 底图.length; i++) {
        let canvasWrapper = document.createElement('div');
        canvasWrapper.className = 'canvas-wrapper';
        let canvasToolbar = document.createElement('div');
        canvasToolbar.className = 'canvas-toolbar';
        canvasToolbar.innerHTML = `<span>区域 ${i + 1}</span><button class="copy-btn" data-idx="${i}">打印中心坐标</button>`;
        let canvas = document.createElement('canvas');
        canvas.id = `canvas${i}`;
        canvasWrapper.appendChild(canvasToolbar);
        canvasWrapper.appendChild(canvas);
        gridContainer.appendChild(canvasWrapper);
    }

    // 3. 填充预设下拉菜单
    for (let i = 0; i < 预设.length; i++) {
        selectPreset.innerHTML += `<option value="${预设[i].名称}">${预设[i].名称}</option>`;
    }
    // 设置默认选中项
    for (let i = 0; i < 预设.length; i++) {
        if (预设[i].名称 === 默认预设) {
            selectPreset.value = 预设[i].名称;
            currentPreset = 预设[i].坐标;
            baseConfigs = currentPreset.map(item => ({
                x: item.横轴,
                y: item.纵轴,
                scale: item.缩放,
                angle: item.旋转
            }));
            break;
        }
    }

    // 监听下拉菜单的 change 事件
    selectPreset.addEventListener('change', (event) => {
        // 获取选中的值 (event.target.value)
        console.log('预设更改为:', event.target.value);
        // // 根据选中的值更新当前预设
        const selectedPreset = 预设.find(p => p.名称 === event.target.value);
        if (selectedPreset) {
            baseConfigs = selectedPreset.坐标.map(item => ({
                x: item.横轴,
                y: item.纵轴,
                scale: item.缩放,
                angle: item.旋转
            }));
        }
    });

    // 4. 初始化个体偏移量
    const individualOffsets = baseConfigs.map(() => ({ x: 0, y: 0 }));
    let file_name = ``;
    const state = {
        modelImages: new Array(底图.length).fill(null),
        illustration: null,
        globalX: 0, globalY: 0, globalScale: 1.0, globalAngle: 0
    };

    // 5. 获取所有画布和上下文
    const canvases = Array.from({ length: 底图.length }, (_, i) => document.getElementById(`canvas${i}`));
    const ctxs = canvases.map(c => c.getContext('2d'));
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');

    // 6. 初始化加载底图
    function init() {
        let loadedCount = 0;
        底图.forEach((name, index) => {
            const img = new Image();
            img.src = `image/${name}`;
            img.onload = () => {
                state.modelImages[index] = img;
                canvases[index].width = img.width;
                canvases[index].height = img.height;
                loadedCount++;
                // 确保所有底图加载完毕后再渲染
                if (loadedCount === 底图.length) drawAll();
            };
            img.onerror = () => { console.warn(`无法加载模特图 image/${name}，请检查路径。`); }
        });
    }

    /**
     * 核心渲染 (动态循环遍历)
     */
    function drawAll() {
        for (let i = 0; i < 底图.length; i++) {
            const canvas = canvases[i];
            const ctx = ctxs[i];
            const modelImg = state.modelImages[i];
            if (!modelImg) continue;

            // 1. 绘制模特底图
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(modelImg, 0, 0);

            // 2. 绘制插画
            if (state.illustration) {
                const bc = baseConfigs[i];
                const io = individualOffsets[i];
                // 计算最终几何中心坐标
                const finalCenterX = bc.x + state.globalX + io.x;
                const finalCenterY = bc.y + state.globalY + io.y;
                // 最终参数
                const finalScale = bc.scale * state.globalScale;
                const finalAngle = bc.angle + state.globalAngle;

                ctx.save();
                ctx.translate(finalCenterX, finalCenterY);
                ctx.rotate(finalAngle * Math.PI / 180);
                const w = state.illustration.width * finalScale;
                const h = state.illustration.height * finalScale;
                ctx.drawImage(state.illustration, -w / 2, 0, w, h);
                ctx.restore();
            }
        }
    }

    // --- 交互：局部画布拖拽微调 ---
    let isDragging = false;
    let activeIndex = null;
    let lastX = 0, lastY = 0;
    canvases.forEach((canvas, i) => {
        canvas.addEventListener('mousedown', (e) => {
            if (!state.illustration) return;
            isDragging = true;
            activeIndex = i;
            lastX = e.clientX;
            lastY = e.clientY;
        });
    });

    window.addEventListener('mousemove', (e) => {
        if (!isDragging || activeIndex === null) return;
        const canvas = canvases[activeIndex];
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const dx = (e.clientX - lastX) * scaleX;
        const dy = (e.clientY - lastY) * scaleY;

        individualOffsets[activeIndex].x += dx;
        individualOffsets[activeIndex].y += dy;
        lastX = e.clientX;
        lastY = e.clientY;
        drawAll();
    });
    window.addEventListener('mouseup', () => { isDragging = false; activeIndex = null; });


    // --- 交互：导入文件 ---
    dropZone.addEventListener('click', () => fileInput.click());
    dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        if (e.dataTransfer.files[0]) loadIllustration(e.dataTransfer.files[0]);
    });
    fileInput.addEventListener('change', (e) => {
        if (e.target.files[0]) loadIllustration(e.target.files[0]);
    });

    /**
     * 加载插画
     * @param {File} file - 要加载的文件
     */
    function loadIllustration(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                state.illustration = img;
                dropZone.innerText = `已导入: ${file.name}`;
                file_name = file.name;
                drawAll();
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    // --- 交互：全局控制 ---
    document.getElementById('global-x').addEventListener('input', (e) => { state.globalX = parseInt(e.target.value); drawAll(); });
    document.getElementById('global-y').addEventListener('input', (e) => { state.globalY = parseInt(e.target.value); drawAll(); });
    document.getElementById('scale-slider').addEventListener('input', (e) => {
        state.globalScale = parseFloat(e.target.value);
        document.getElementById('scale-val').innerText = state.globalScale.toFixed(2);
        drawAll();
    });
    document.getElementById('angle-slider').addEventListener('input', (e) => {
        state.globalAngle = parseInt(e.target.value);
        document.getElementById('angle-val').innerText = state.globalAngle;
        drawAll();
    });

    // --- 功能：获取最终坐标（逆向映射回中文对象） ---
    function getFinalConfig(index) {
        return {
            横轴: Math.round(baseConfigs[index].x + state.globalX + individualOffsets[index].x),
            纵轴: Math.round(baseConfigs[index].y + state.globalY + individualOffsets[index].y),
            缩放: Number((baseConfigs[index].scale * state.globalScale).toFixed(3)),
            旋转: Number((baseConfigs[index].angle + state.globalAngle).toFixed(1))
        };
    }

    // 打印单张坐标 (使用事件委托机制，因为按钮是动态生成的)
    document.querySelectorAll('.copy-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const idx = parseInt(e.target.getAttribute('data-idx'));
            const config = getFinalConfig(idx);
            console.log(`区域 ${idx + 1} 中心基准坐标:`, config);
            alert(`区域 ${idx + 1}【中心点】坐标已打印至控制台 (F12)`);
        });
    });

    // 打印全部坐标
    document.getElementById('print-all-btn').addEventListener('click', () => {
        // 动态依据底图数量拉取配置
        const allConfigs = Array.from({ length: 底图.length }, (_, i) => getFinalConfig(i));
        console.log(`【请按照格式修改 "config.js" 文件内的参数】:`);
        console.log(JSON.stringify(allConfigs, null, 4));
        alert("所有【中心基准】配置已格式化输出，请按键盘 F12 打开控制台查看。");
    });

    /**
     * 防抖函数，用于限制函数的执行频率
     * @param {*} func 
     * @param {*} wait 
     * @returns 
     */
    function debounce(func, wait = 300) {
        let timerId;
        return function (...args) {
            clearTimeout(timerId);
            timerId = setTimeout(() => {
                func(...args);
            }, wait);
        };
    }

    // --- 功能：批量下载 ---
    function downloadAll() {
        if (!state.illustration) return alert('请先导入插画！');
        canvases.forEach((canvas, i) => {
            if (!state.modelImages[i]) return;
            const dataURL = canvas.toDataURL('image/png');
            const link = document.createElement('a');
            link.download = `${file_name.substring(0, file_name.lastIndexOf('.'))}_${i + 1}.png`;
            link.href = dataURL;
            link.click();
        });
    }
    // 1. 先生成防抖后的“目标函数”
    const debouncedDownload = debounce(downloadAll, 300);

    // 2. 将这个生成的函数绑定给点击事件
    document.getElementById('download-btn').addEventListener('click', debouncedDownload);

    // 启动
    init();
} catch (error) {
    alert(`初始化过程中发生错误: 请检查config.js文件; ${error.message}`)
}