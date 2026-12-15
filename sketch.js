const debugStatus = document.getElementById('debug-status');
const errorBox = document.getElementById('error-box');

/**
 * 更新左上角狀態列文字
 */
function setStatus(text) {
  if (debugStatus) {
    debugStatus.textContent = text;
  }
}

/**
 * 在畫面上顯示錯誤訊息
 */
function showError(msg) {
  console.error(msg);
  setStatus(`錯誤：${msg}`);
  if (errorBox) {
    errorBox.textContent = msg;
    errorBox.classList.remove('hidden');
  }
}

setStatus('載入 sketch.js 中...');

window.addEventListener('error', (e) => {
  showError(`執行錯誤：${e.message || '未知錯誤'}`);
});

window.addEventListener('unhandledrejection', (e) => {
  showError(`模組載入失敗：${e.reason?.message || e.reason || '請檢查 three.module.js 路徑'}`);
});

/**
 * 載入本地 three 模組（由 index.html 的 importmap 對應 ./lib/three.module.js）
 */
async function loadThreeModule() {
  try {
    return await import('three');
  } catch (err1) {
    try {
      const mod = await import('./three.module.js');
      showError(
        '偵測到根目錄有 ./three.module.js，但 importmap 指向 ./lib/three.module.js。請調整路徑使其一致。'
      );
      return mod;
    } catch (err2) {
      throw err1;
    }
  }
}

async function initTownGame() {
  let THREE;
  try {
    THREE = await loadThreeModule();
  } catch (err) {
    showError(
      `無法載入 three.module.js（${err?.message || '路徑錯誤'}）。請確認檔案存在並透過本機伺服器或 GitHub Pages 開啟。`
    );
    return;
  }

  try {
    // ==========================================
    // 1. 場景、相機與渲染器初始化
    // ==========================================
    const container = document.getElementById('canvas-container');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb); // 天空藍背景

    const width = window.innerWidth || 1280;
    const height = window.innerHeight || 720;

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 200);
    camera.position.set(0, 5.5, -5.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // ==========================================
    // 2. 燈光設定
    // ==========================================
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.1);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
    dirLight.position.set(12, 24, 15);
    scene.add(dirLight);

    // ==========================================
    // 3. 40×40 草地與多條道路
    // ==========================================
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.MeshBasicMaterial({ color: 0x5da148, side: THREE.DoubleSide })
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    const roadMat = new THREE.MeshBasicMaterial({ color: 0x3b3f46, side: THREE.DoubleSide });

    // 南北向道路
    const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(5, 40), roadMat);
    roadNS.rotation.x = -Math.PI / 2;
    roadNS.position.y = 0.02;
    scene.add(roadNS);

    // 東西向道路
    const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(40, 5), roadMat);
    roadEW.rotation.x = -Math.PI / 2;
    roadEW.position.y = 0.02;
    scene.add(roadEW);

    // 北側支線道路
    const roadNorthSub = new THREE.Mesh(new THREE.PlaneGeometry(24, 3.6), roadMat);
    roadNorthSub.rotation.x = -Math.PI / 2;
    roadNorthSub.position.set(4, 0.02, -9.5);
    scene.add(roadNorthSub);

    // 道路白色虛線
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf5f5f5, side: THREE.DoubleSide });
    for (let i = -18; i <= 18; i += 3) {
      if (Math.abs(i) < 3) continue;
      const dashNS = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 1.4), lineMat);
      dashNS.rotation.x = -Math.PI / 2;
      dashNS.position.set(0, 0.04, i);
      scene.add(dashNS);

      const dashEW = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.25), lineMat);
      dashEW.rotation.x = -Math.PI / 2;
      dashEW.position.set(i, 0.04, 0);
      scene.add(dashEW);
    }

    // ==========================================
    // 4. 碰撞箱陣列與一般房子建立函式
    // ==========================================
    const colliders = [];

    /**
     * 建立一般民宅（方塊牆身 + 四角錐屋頂 + 門）並加入碰撞箱
     */
    function createNormalHouse(x, z, width, height, depth, wallColor, roofColor, rotationY = 0) {
      const houseGroup = new THREE.Group();
      houseGroup.position.set(x, 0, z);
      houseGroup.rotation.y = rotationY;

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        new THREE.MeshBasicMaterial({ color: wallColor })
      );
      body.position.y = height / 2;
      houseGroup.add(body);

      const roofRadius = Math.max(width, depth) * 0.78;
      const roofHeight = height * 0.65;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(roofRadius, roofHeight, 4),
        new THREE.MeshBasicMaterial({ color: roofColor })
      );
      roof.position.y = height + roofHeight / 2;
      roof.rotation.y = Math.PI / 4;
      houseGroup.add(roof);

      const door = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 2.0, 0.16),
        new THREE.MeshBasicMaterial({ color: 0x5c3a21 })
      );
      door.position.set(0, 1.0, depth / 2 + 0.05);
      houseGroup.add(door);

      scene.add(houseGroup);

      const isRotated = Math.abs(Math.sin(rotationY)) > 0.5;
      const colW = isRotated ? depth : width;
      const colD = isRotated ? width : depth;
      colliders.push({
        minX: x - colW / 2 - 0.35,
        maxX: x + colW / 2 + 0.35,
        minZ: z - colD / 2 - 0.35,
        maxZ: z + colD / 2 + 0.35
      });
    }

    // 3 棟不同顏色的房子
    createNormalHouse(-9, -6, 4.5, 3.4, 4.5, 0xf2d16b, 0xc0392b, 0);
    createNormalHouse(-9, 9, 5.0, 3.6, 4.2, 0x85c1e9, 0x2874a6, Math.PI / 2);
    createNormalHouse(9, 9, 4.6, 3.5, 4.6, 0xf5b7b1, 0x7d3c98, Math.PI);

    // ==========================================
    // 5. 建立「電玩店」與可旋轉大門、霓虹招牌
    // ==========================================
    const arcadePos = { x: 9.5, z: -4.5 };
    const arcadeSize = { w: 6.4, h: 4.5, d: 5.6 };

    const arcadeGroup = new THREE.Group();
    arcadeGroup.position.set(arcadePos.x, 0, arcadePos.z);

    // 深紫色大房子主體
    const arcadeBody = new THREE.Mesh(
      new THREE.BoxGeometry(arcadeSize.w, arcadeSize.h, arcadeSize.d),
      new THREE.MeshBasicMaterial({ color: 0x3b1766 })
    );
    arcadeBody.position.y = arcadeSize.h / 2;
    arcadeGroup.add(arcadeBody);

    // 四角錐屋頂
    const arcadeRoof = new THREE.Mesh(
      new THREE.ConeGeometry(5.2, 2.6, 4),
      new THREE.MeshBasicMaterial({ color: 0x220b3d })
    );
    arcadeRoof.position.y = arcadeSize.h + 1.3;
    arcadeRoof.rotation.y = Math.PI / 4;
    arcadeGroup.add(arcadeRoof);

    // 門框後方深色入口
    const doorwayHole = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 2.4),
      new THREE.MeshBasicMaterial({ color: 0x090314, side: THREE.DoubleSide })
    );
    doorwayHole.position.set(0, 1.2, arcadeSize.d / 2 + 0.02);
    arcadeGroup.add(doorwayHole);

    // 門軸設在左側門邊，旋轉 doorPivot.rotation.y 即可轉開
    const doorWidth = 1.5;
    const doorHeight = 2.4;
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-doorWidth / 2, 0, arcadeSize.d / 2 + 0.04);

    const arcadeDoor = new THREE.Mesh(
      new THREE.BoxGeometry(doorWidth, doorHeight, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x9b4dca })
    );
    arcadeDoor.position.set(doorWidth / 2, doorHeight / 2, 0);
    doorPivot.add(arcadeDoor);

    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffd700 })
    );
    knob.position.set(doorWidth - 0.22, doorHeight / 2, 0.12);
    doorPivot.add(knob);

    arcadeGroup.add(doorPivot);

    // CanvasTexture 霓虹粉紅字招牌「GAME 電玩店」
    function createArcadeSignTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 192;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#18092e';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#ff2a85';
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

      ctx.fillStyle = '#ff66b2';
      ctx.shadowColor = '#ff1493';
      ctx.shadowBlur = 18;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 52px sans-serif';
      ctx.fillText('GAME 電玩店', canvas.width / 2, canvas.height / 2);

      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;
      return texture;
    }

    const signTexture = createArcadeSignTexture();
    const signMaterials = [
      new THREE.MeshBasicMaterial({ color: 0x220b3d }),
      new THREE.MeshBasicMaterial({ color: 0x220b3d }),
      new THREE.MeshBasicMaterial({ color: 0x220b3d }),
      new THREE.MeshBasicMaterial({ color: 0x220b3d }),
      new THREE.MeshBasicMaterial({ map: signTexture }),
      new THREE.MeshBasicMaterial({ color: 0x220b3d })
    ];
    const signMesh = new THREE.Mesh(new THREE.BoxGeometry(5.0, 1.65, 0.35), signMaterials);
    signMesh.position.set(0, arcadeSize.h + 0.65, arcadeSize.d / 2 + 0.95);
    arcadeGroup.add(signMesh);

    scene.add(arcadeGroup);

    colliders.push({
      minX: arcadePos.x - arcadeSize.w / 2 - 0.35,
      maxX: arcadePos.x + arcadeSize.w / 2 + 0.35,
      minZ: arcadePos.z - arcadeSize.d / 2 - 0.35,
      maxZ: arcadePos.z + arcadeSize.d / 2 + 0.35
    });

    const arcadeDoorWorldPos = new THREE.Vector3(
      arcadePos.x,
      0,
      arcadePos.z + arcadeSize.d / 2 + 0.8
    );

    // ==========================================
    // 6. 建立顏色一致的多棵樹
    // ==========================================
    const trunkMat = new THREE.MeshBasicMaterial({ color: 0x6e472b });
    const leavesMat = new THREE.MeshBasicMaterial({ color: 0x2e7d32 });

    function createTree(x, z) {
      const treeGroup = new THREE.Group();
      treeGroup.position.set(x, 0, z);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.8, 10), trunkMat);
      trunk.position.y = 0.9;
      treeGroup.add(trunk);

      const leavesBottom = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.2, 10), leavesMat);
      leavesBottom.position.y = 2.4;
      treeGroup.add(leavesBottom);

      const leavesTop = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.8, 10), leavesMat);
      leavesTop.position.y = 3.5;
      treeGroup.add(leavesTop);

      scene.add(treeGroup);

      colliders.push({
        minX: x - 0.55,
        maxX: x + 0.55,
        minZ: z - 0.55,
        maxZ: z + 0.55
      });
    }

    const treeLocations = [
      [-15, -15], [-4.5, -14], [-15, -3.8],
      [4.2, -15],  [16, -14],   [16, -1.5],
      [-15, 4.2],  [-15, 15],   [-4.2, 15],
      [4.2, 15],   [15, 4.2],   [15, 15]
    ];
    treeLocations.forEach(([tx, tz]) => createTree(tx, tz));

    // ==========================================
    // 7. 建立主角（方塊身體、球形頭、圓柱手腳、紅帽子）
    // ==========================================
    const player = new THREE.Group();
    // 起始位置：面向電玩店，一開場就看得到招牌
    player.position.set(0, 0, 8);
    player.rotation.y = 2.49;
    scene.add(player);

    const skinMat = new THREE.MeshBasicMaterial({ color: 0xffcc99 });
    const shirtMat = new THREE.MeshBasicMaterial({ color: 0x2980b9 });
    const pantsMat = new THREE.MeshBasicMaterial({ color: 0x2c3e50 });
    const hatMat = new THREE.MeshBasicMaterial({ color: 0xe74c3c });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.9, 0.42), shirtMat);
    torso.position.y = 1.15;
    player.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 16), skinMat);
    head.position.y = 1.98;
    player.add(head);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
    leftEye.position.set(-0.12, 2.02, 0.33);
    const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
    rightEye.position.set(0.12, 2.02, 0.33);
    player.add(leftEye, rightEye);

    const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.25, 16), hatMat);
    hatCrown.position.y = 2.32;
    player.add(hatCrown);

    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 16), hatMat);
    hatBrim.position.set(0, 2.21, 0.06);
    player.add(hatBrim);

    function createLimb(radius, length, material, pivotY, pivotX) {
      const pivot = new THREE.Group();
      pivot.position.set(pivotX, pivotY, 0);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 12), material);
      mesh.position.y = -length / 2;
      pivot.add(mesh);
      player.add(pivot);
      return pivot;
    }

    const leftArmPivot = createLimb(0.11, 0.72, skinMat, 1.52, -0.5);
    const rightArmPivot = createLimb(0.11, 0.72, skinMat, 1.52, 0.5);
    const leftLegPivot = createLimb(0.13, 0.72, pantsMat, 0.72, -0.2);
    const rightLegPivot = createLimb(0.13, 0.72, pantsMat, 0.72, 0.2);

    // ==========================================
    // 8. WASD 移動、滑鼠視角與手機觸控控制
    // ==========================================
    const keys = {
      forward: false,
      backward: false,
      left: false,
      right: false
    };

    let cameraYaw = 2.49;
    let cameraPitch = 0.35;
    let isDraggingMouse = false;
    let lastMouseX = 0;
    let lastMouseY = 0;

    let gameState = 'ROAM';
    let canOpenDoor = false;

    const promptBox = document.getElementById('prompt-box');
    const fadeOverlay = document.getElementById('fade-overlay');
    const gameFrame = document.getElementById('game-frame');
    const clearBanner = document.getElementById('clear-banner');
    const btnAction = document.getElementById('btn-action');

    function tryOpenArcadeDoor() {
      if (gameState === 'ROAM' && canOpenDoor) {
        startEnterSequence();
      }
    }

    // 鍵盤：方向鍵或 WASD 走路和轉彎，E 開門
    const keyMap = {
      KeyW: 'forward', ArrowUp: 'forward',
      KeyS: 'backward', ArrowDown: 'backward',
      KeyA: 'left', ArrowLeft: 'left',
      KeyD: 'right', ArrowRight: 'right'
    };

    window.addEventListener('keydown', (e) => {
      if (gameState !== 'ROAM') return;
      if (keyMap[e.code]) {
        e.preventDefault();
        keys[keyMap[e.code]] = true;
      }
      if (e.code === 'KeyE') {
        e.preventDefault();
        tryOpenArcadeDoor();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (keyMap[e.code]) keys[keyMap[e.code]] = false;
    });

    // 滑鼠拖曳調整視角
    renderer.domElement.addEventListener('mousedown', (e) => {
      if (gameState !== 'ROAM') return;
      isDraggingMouse = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    });

    window.addEventListener('mouseup', () => {
      isDraggingMouse = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (gameState !== 'ROAM' || !isDraggingMouse) return;
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;

      const sensitivity = 0.0065;
      cameraYaw -= dx * sensitivity;
      cameraPitch = Math.max(0.08, Math.min(1.15, cameraPitch + dy * sensitivity));
    });

    // 手機虛擬方向鍵綁定
    function bindHoldButton(elementId, keyName) {
      const btn = document.getElementById(elementId);
      const press = (e) => {
        e.preventDefault();
        keys[keyName] = true;
        btn.classList.add('pressed');
      };
      const release = (e) => {
        e.preventDefault();
        keys[keyName] = false;
        btn.classList.remove('pressed');
      };
      btn.addEventListener('touchstart', press, { passive: false });
      btn.addEventListener('touchend', release, { passive: false });
      btn.addEventListener('touchcancel', release, { passive: false });
      btn.addEventListener('mousedown', press);
      btn.addEventListener('mouseup', release);
      btn.addEventListener('mouseleave', release);
    }

    bindHoldButton('btn-up', 'forward');
    bindHoldButton('btn-down', 'backward');
    bindHoldButton('btn-left', 'left');
    bindHoldButton('btn-right', 'right');

    btnAction.addEventListener('touchstart', (e) => {
      e.preventDefault();
      btnAction.classList.add('pressed');
      tryOpenArcadeDoor();
    }, { passive: false });

    btnAction.addEventListener('touchend', (e) => {
      e.preventDefault();
      btnAction.classList.remove('pressed');
    }, { passive: false });

    btnAction.addEventListener('click', () => {
      tryOpenArcadeDoor();
    });

    // ==========================================
    // 9. 進出電玩店與 iframe 遊戲溝通
    // ==========================================
    let sequenceTimer = 0;

    function startEnterSequence() {
      gameState = 'ENTERING';
      cameraYaw = Math.PI; // 從正面看開門
      clearBanner.classList.add('hidden');
      sequenceTimer = 0;
      isDraggingMouse = false;
      promptBox.classList.add('hidden');
      keys.forward = keys.backward = keys.left = keys.right = false;
    }

    /**
     * 載入 game/index.html 並將焦點交給 iframe 內的 2D 遊戲
     */
    function launchArcadeGame() {
      gameState = 'PLAYING';
      fadeOverlay.classList.remove('active');
      if (errorBox) errorBox.classList.add('hidden');

      const basePath = window.location.pathname.endsWith('/')
        ? window.location.pathname
        : window.location.pathname.replace(/[^/]+$/, '');
      const targetUrl = basePath.endsWith('/game/')
        ? new URL('index.html', window.location.href).href
        : new URL('game/index.html', window.location.href).href;

      gameFrame.onload = () => {
        setStatus('電玩店遊戲已載入（按 F12 可看 2D 遊戲主控台）');
        try {
          gameFrame.focus();
          if (gameFrame.contentWindow) {
            gameFrame.contentWindow.focus();
          }
        } catch (err) {
          console.warn('焦點設定提醒：', err);
        }
      };

      gameFrame.classList.remove('hidden');
      gameFrame.src = targetUrl;
    }

    window.addEventListener('message', (event) => {
      const data = event.data;
      if (gameState === 'PLAYING' && data && data.type === 'game-cleared') {
        const score = data.score ?? 0;
        handleGameCleared(score);
      }
    });

    function handleGameCleared(score) {
      gameFrame.classList.add('hidden');
      gameFrame.src = 'about:blank';
      window.focus();

      clearBanner.textContent = `闖關完成！得分 ${score} / 3`;
      clearBanner.classList.remove('hidden');

      fadeOverlay.classList.remove('active');

      player.position.set(arcadePos.x, 0, arcadePos.z + arcadeSize.d / 2 - 0.5);
      player.rotation.y = 0;
      cameraYaw = Math.PI; // 相機在門外，才看得到主角跑出來
      doorPivot.rotation.y = -Math.PI * 0.6;

      gameState = 'EXITING';
      sequenceTimer = 0;
    }

    // ==========================================
    // 10. 碰撞偵測與邊界限制
    // ==========================================
    function checkCollision(nextX, nextZ) {
      const limit = 19.2;
      if (nextX < -limit || nextX > limit || nextZ < -limit || nextZ > limit) {
        return true;
      }

      for (const box of colliders) {
        if (nextX > box.minX && nextX < box.maxX && nextZ > box.minZ && nextZ < box.maxZ) {
          return true;
        }
      }
      return false;
    }

    // ==========================================
    // 11. 主動畫迴圈與相機跟隨
    // ==========================================
    const clock = new THREE.Clock();
    let walkCycle = 0;
    let frameCount = 0;

    function animate() {
      requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      frameCount += 1;

      if (gameState === 'ROAM') {
        const moveSpeed = 6.5;
        // 左右鍵轉彎
        cameraYaw += ((keys.left ? 1 : 0) - (keys.right ? 1 : 0)) * 2.4 * dt;
        player.rotation.y = cameraYaw;

        // 上下鍵前進、後退
        const dir = (keys.forward ? 1 : 0) - (keys.backward ? 0.75 : 0);
        const isMoving = dir !== 0;

        if (isMoving) {
          const stepX = Math.sin(cameraYaw) * dir * moveSpeed * dt;
          const stepZ = Math.cos(cameraYaw) * dir * moveSpeed * dt;

          if (!checkCollision(player.position.x + stepX, player.position.z)) {
            player.position.x += stepX;
          }
          if (!checkCollision(player.position.x, player.position.z + stepZ)) {
            player.position.z += stepZ;
          }
        }

        if (isMoving) {
          walkCycle += dt * 11;
          const swing = Math.sin(walkCycle) * 0.65;
          leftArmPivot.rotation.x = swing;
          rightArmPivot.rotation.x = -swing;
          leftLegPivot.rotation.x = -swing;
          rightLegPivot.rotation.x = swing;
        } else {
          leftArmPivot.rotation.x *= 0.8;
          rightArmPivot.rotation.x *= 0.8;
          leftLegPivot.rotation.x *= 0.8;
          rightLegPivot.rotation.x *= 0.8;
        }

        const distToDoor = player.position.distanceTo(arcadeDoorWorldPos);
        if (distToDoor <= 2.0) {
          canOpenDoor = true;
          promptBox.classList.remove('hidden');
        } else {
          canOpenDoor = false;
          promptBox.classList.add('hidden');
        }

      } else if (gameState === 'ENTERING') {
        sequenceTimer += dt;

        if (sequenceTimer < 0.65) {
          doorPivot.rotation.y = -Math.PI * 0.6 * (sequenceTimer / 0.65);
        } else {
          doorPivot.rotation.y = -Math.PI * 0.6;
        }

        if (sequenceTimer >= 0.45 && sequenceTimer < 1.35) {
          const targetX = arcadePos.x;
          const targetZ = arcadePos.z + arcadeSize.d / 2 - 0.6;
          player.rotation.y = Math.PI;
          player.position.x += (targetX - player.position.x) * 6 * dt;
          player.position.z += (targetZ - player.position.z) * 3.5 * dt;

          walkCycle += dt * 12;
          const swing = Math.sin(walkCycle) * 0.65;
          leftArmPivot.rotation.x = swing;
          rightArmPivot.rotation.x = -swing;
          leftLegPivot.rotation.x = -swing;
          rightLegPivot.rotation.x = swing;
        }

        if (sequenceTimer >= 0.85) {
          fadeOverlay.classList.add('active');
        }

        if (sequenceTimer >= 1.35) {
          launchArcadeGame();
        }

      } else if (gameState === 'EXITING') {
        sequenceTimer += dt;

        if (sequenceTimer < 0.75) {
          player.position.z += 4.2 * dt;
          walkCycle += dt * 15;
          const swing = Math.sin(walkCycle) * 0.75;
          leftArmPivot.rotation.x = swing;
          rightArmPivot.rotation.x = -swing;
          leftLegPivot.rotation.x = -swing;
          rightLegPivot.rotation.x = swing;

        } else if (sequenceTimer < 1.55) {
          const jumpPhase = (sequenceTimer - 0.75) / 0.8;
          player.position.y = Math.sin(jumpPhase * Math.PI) * 1.1;

          leftArmPivot.rotation.x = -Math.PI * 0.88;
          rightArmPivot.rotation.x = -Math.PI * 0.88;
          leftLegPivot.rotation.x = 0;
          rightLegPivot.rotation.x = 0;

        } else if (sequenceTimer < 2.2) {
          player.position.y = 0;
          leftArmPivot.rotation.x *= 0.85;
          rightArmPivot.rotation.x *= 0.85;

          const closeProgress = (sequenceTimer - 1.55) / 0.65;
          doorPivot.rotation.y = -Math.PI * 0.6 * (1 - closeProgress);

        } else {
          player.position.y = 0;
          doorPivot.rotation.y = 0;
          leftArmPivot.rotation.x = 0;
          rightArmPivot.rotation.x = 0;
          // 轉向道路後恢復操作，橫幅 4 秒後消失
          cameraYaw = -Math.PI / 2;
          player.rotation.y = cameraYaw;
          gameState = 'ROAM';
          setTimeout(() => clearBanner.classList.add('hidden'), 4000);
        }
      }

      const distance = 7.2;
      const horizDist = Math.cos(cameraPitch) * distance;
      const vertDist = Math.sin(cameraPitch) * distance;

      const desiredCamPos = new THREE.Vector3(
        player.position.x - Math.sin(cameraYaw) * horizDist,
        player.position.y + vertDist,
        player.position.z - Math.cos(cameraYaw) * horizDist
      );

      camera.position.lerp(desiredCamPos, 0.16);
      const lookTarget = player.position.clone().add(new THREE.Vector3(0, 1.5, 0));
      camera.lookAt(lookTarget);

      renderer.render(scene, camera);

      if (gameState !== 'PLAYING' && frameCount % 15 === 1) {
        setStatus(
          `方向鍵／WASD 走路與轉彎 + 滑鼠拖曳轉視角 | 位置: (${player.position.x.toFixed(1)}, ${player.position.z.toFixed(1)})`
        );
      }
    }

    window.addEventListener('resize', () => {
      const w = window.innerWidth || 1280;
      const h = window.innerHeight || 720;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });

    animate();
  } catch (err) {
    showError(`初始化失敗：${err.message}`);
  }
}

initTownGame();