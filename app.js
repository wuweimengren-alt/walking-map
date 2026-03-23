document.addEventListener('DOMContentLoaded', () => {
  const unitRadios = document.querySelectorAll('input[name="unit"]');
  const targetInput = document.getElementById('target-value');
  const unitLabel = document.getElementById('unit-label');
  const conversionHint = document.getElementById('conversion-hint');
  const goalMode = document.getElementById('goal-mode');
  const addressInputGroup = document.getElementById('address-input-group');
  const addressInput = document.getElementById('goal-address');
  const generateBtn = document.getElementById('generate-btn');
  const errorMsg = document.getElementById('error-message');
  const btnText = document.querySelector('.btn-text');
  const btnLoader = document.getElementById('btn-loader');
  
  const timeRadios = document.querySelectorAll('input[name="time-mode"]');
  const timeInput = document.getElementById('time-input');
  const timeCalcResult = document.getElementById('time-calc-result');

  // STEP_LENGTH in meters (0.7m per step)
  const STEP_LENGTH = 0.7;

  // Initialize UI events
  unitRadios.forEach(radio => {
    radio.addEventListener('change', (e) => {
      const isDist = e.target.value === 'distance';
      unitLabel.textContent = isDist ? 'km' : '歩';
      targetInput.placeholder = isDist ? '例: 3' : '例: 5000';
      targetInput.step = isDist ? '0.1' : '100';
      targetInput.value = '';
      updateConversionHint();
      updateTimeCalculation();
    });
  });

  targetInput.addEventListener('input', () => {
    updateConversionHint();
    updateTimeCalculation();
  });

  goalMode.addEventListener('change', (e) => {
    if (e.target.value === 'roundtrip') {
      addressInputGroup.classList.add('hidden');
    } else {
      addressInputGroup.classList.remove('hidden');
      addressInput.placeholder = e.target.value === 'home' ? '自宅の住所を入力' : '目的地（施設名・住所）を入力';
    }
  });

  function updateConversionHint() {
    const val = parseFloat(targetInput.value);
    if (isNaN(val) || val <= 0) {
      conversionHint.textContent = '';
      return;
    }
    
    const isDist = document.querySelector('input[name="unit"]:checked').value === 'distance';
    if (isDist) {
      // km to steps
      const steps = Math.round((val * 1000) / STEP_LENGTH);
      conversionHint.textContent = `目安: 約 ${steps.toLocaleString()} 歩`;
    } else {
      // steps to km
      const km = (val * STEP_LENGTH) / 1000;
      conversionHint.textContent = `目安: 約 ${km.toFixed(2)} km`;
    }
  }

  function updateTimeCalculation() {
    const targetDistanceM = getTargetDistanceMeters();
    const timeVal = timeInput.value;
    
    if (!targetDistanceM || !timeVal) {
      timeCalcResult.innerHTML = '';
      return;
    }

    // 徒歩の速度の目安: 不動産基準 80m/分
    const walkMinutes = Math.ceil(targetDistanceM / 80);
    const timeMode = document.querySelector('input[name="time-mode"]:checked').value;
    
    const [hours, mins] = timeVal.split(':').map(Number);
    const date = new Date();
    date.setHours(hours, mins, 0, 0);

    if (timeMode === 'departure') {
      date.setMinutes(date.getMinutes() + walkMinutes);
      const arrHours = String(date.getHours()).padStart(2, '0');
      const arrMins = String(date.getMinutes()).padStart(2, '0');
      timeCalcResult.innerHTML = `徒歩の目安時間: <strong>約 ${walkMinutes} 分</strong><br>到着予定: <strong>${arrHours}:${arrMins}</strong>`;
    } else {
      date.setMinutes(date.getMinutes() - walkMinutes);
      const depHours = String(date.getHours()).padStart(2, '0');
      const depMins = String(date.getMinutes()).padStart(2, '0');
      timeCalcResult.innerHTML = `徒歩の目安時間: <strong>約 ${walkMinutes} 分</strong><br>出発するべき時刻: <strong>${depHours}:${depMins}</strong>`;
    }
  }

  // Set default time and listeners
  const now = new Date();
  timeInput.value = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  
  timeRadios.forEach(r => r.addEventListener('change', updateTimeCalculation));
  timeInput.addEventListener('input', updateTimeCalculation);

  function showError(msg) {
    errorMsg.textContent = msg;
    errorMsg.classList.remove('hidden');
  }

  function hideError() {
    errorMsg.classList.add('hidden');
  }

  function setLoading(isLoading) {
    generateBtn.disabled = isLoading;
    if (isLoading) {
      btnText.textContent = 'ルート生成中...';
      btnLoader.classList.remove('hidden');
    } else {
      btnText.textContent = 'ルートを生成して出発';
      btnLoader.classList.add('hidden');
    }
  }

  function getTargetDistanceMeters() {
    const val = parseFloat(targetInput.value);
    if (isNaN(val) || val <= 0) return null;
    
    const isDist = document.querySelector('input[name="unit"]:checked').value === 'distance';
    if (isDist) {
      return val * 1000;
    } else {
      return val * STEP_LENGTH;
    }
  }

  function getCurrentPosition() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('お使いのブラウザは位置情報に対応していません。'));
        return;
      }
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      });
    });
  }

  // Calculate distance between two lat/lng in meters (Haversine)
  function calcDistance(lat1, lon1, lat2, lon2) {
    const R = 6371e3; // Earth radius in meters
    const rad = Math.PI / 180;
    const φ1 = lat1 * rad;
    const φ2 = lat2 * rad;
    const Δφ = (lat2 - lat1) * rad;
    const Δλ = (lon2 - lon1) * rad;

    const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
              Math.cos(φ1) * Math.cos(φ2) *
              Math.sin(Δλ/2) * Math.sin(Δλ/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }

  // Geocode address using OSM Nominatim API (Japan Priority) with GSI fallback
  async function geocode(address) {
    // 住所のクレンジング: 郵便番号除去、前後の空白除去
    let cleanAddress = address.replace(/〒[0-9\-\uFF0D\u2010-\u2015]+/g, '').trim();
    
    // 検索候補の作成 (ビル名などが邪魔してAPIがエラーになるのを防ぐため、空白区切りの最初の部分も試す)
    const queries = [cleanAddress];
    const parts = cleanAddress.split(/[\s　]+/);
    if (parts.length > 1 && parts[0].length > 4) {
      queries.push(parts[0]);
    }

    let result = null;

    for (const query of queries) {
      if (!query) continue;
      try {
        // 1. OpenStreetMap Nominatim API (駅や主要POIに強い)
        const osmUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1&countrycodes=jp`;
        const osmRes = await fetch(osmUrl, {
          headers: { 'Accept-Language': 'ja' }
        });
        if (osmRes.ok) {
          const osmData = await osmRes.json();
          if (osmData && osmData.length > 0) {
            result = { lat: parseFloat(osmData[0].lat), lng: parseFloat(osmData[0].lon) };
            return result;
          }
        }

        // 2. 国土地理院 API (純粋な住所に強い)
        const gsiUrl = `https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(query)}`;
        const gsiRes = await fetch(gsiUrl);
        if (gsiRes.ok) {
          const data = await gsiRes.json();
          if (data && data.length > 0) {
            const coords = data[0].geometry.coordinates; // [lng, lat]
            // 国土地理院は駅名などでズレることがあるのであくまでフォールバック
            result = { lat: parseFloat(coords[1]), lng: parseFloat(coords[0]) };
            return result;
          }
        }
      } catch (e) {
        console.error('Geocode Error:', e);
      }
    }
    return result;
  }

  // Calculate a detour waypoint
  function calculateWaypoint(startLat, startLng, goalLat, goalLng, targetDistanceM) {
    const straightDist = calcDistance(startLat, startLng, goalLat, goalLng);
    
    // Google Maps walking travel distance is usually 1.2~1.3x straight line.
    // Let's target a straight-line sum of distance roughly targetDistanceM / 1.2
    let targetStraightSum = targetDistanceM / 1.2;

    if (straightDist >= targetStraightSum) {
      // Goal is far enough, no detour needed
      return null;
    }

    // Roundtrip case (start == goal)
    if (straightDist < 10) {
      const radiusM = targetStraightSum / 2;
      const randomAngle = Math.random() * 2 * Math.PI; // Random direction
      
      const dLat = (radiusM / 111000) * Math.sin(randomAngle);
      const dLng = (radiusM / (111000 * Math.cos(startLat * Math.PI / 180))) * Math.cos(randomAngle);
      
      return { lat: startLat + dLat, lng: startLng + dLng };
    }

    // Detour point logic (ellipse)
    const midLat = (startLat + goalLat) / 2;
    const midLng = (startLng + goalLng) / 2;

    const angleStartGoal = Math.atan2(goalLat - startLat, goalLng - startLng);
    
    const halfTarget = targetStraightSum / 2;
    const halfStraight = straightDist / 2;
    
    if (halfTarget <= halfStraight) return null;

    const b = Math.sqrt(Math.pow(halfTarget, 2) - Math.pow(halfStraight, 2));

    // ランダムな楕円上の点（角度θ）を選択して、毎回違うルートを出させる
    const theta = Math.random() * 2 * Math.PI;

    // 楕円のローカル座標 (a = halfTarget)
    const x_L = halfTarget * Math.cos(theta);
    const y_L = b * Math.sin(theta);

    // 回転行列を適用してワールド座標（メートル）へのオフセットを計算
    const x_W = x_L * Math.cos(angleStartGoal) - y_L * Math.sin(angleStartGoal);
    const y_W = x_L * Math.sin(angleStartGoal) + y_L * Math.cos(angleStartGoal);

    // メートルを緯度経度の度数に変換
    const dLat = y_W / 111000;
    const dLng = x_W / (111000 * Math.cos(midLat * Math.PI / 180));

    return { lat: midLat + dLat, lng: midLng + dLng };
  }

  generateBtn.addEventListener('click', async () => {
    hideError();
    
    const targetDistanceM = getTargetDistanceMeters();
    if (!targetDistanceM) {
      showError('目標の距離または歩数を正しく入力してください。');
      return;
    }

    const mode = goalMode.value;
    const address = addressInput.value.trim();
    if (mode !== 'roundtrip' && !address) {
      showError('目的地を入力してください。');
      return;
    }

    setLoading(true);

    try {
      // 1. Get current location
      const pos = await getCurrentPosition();
      const currentLat = pos.coords.latitude;
      const currentLng = pos.coords.longitude;

      let goalLat = currentLat;
      let goalLng = currentLng;
      let mapsDestination = `${currentLat},${currentLng}`;

      // 2. Geocode destination if needed
      if (mode !== 'roundtrip') {
        const geocoded = await geocode(address);
        if (geocoded) {
          goalLat = geocoded.lat;
          goalLng = geocoded.lng;
          mapsDestination = `${goalLat},${goalLng}`;
        } else {
          // Geocode failed (e.g. commercial facility name like "まねきねこ" that free APIs don't know)
          console.warn('Geocoding failed, using text query fallback');
          alert(`「${address}」の正確な座標が取得できなかったため、目標距離に合わせた「迂回・遠回り」の計算ができませんでした（店舗名などは住所変換が困難です）。\nこのままGoogleマップで目的地への【最短経路】を表示します。\n\n※迂回ルートを作りたい場合は、正確な住所（番地まで）を入力するか、周回モードをご利用ください。`);
          
          mapsDestination = encodeURIComponent(address);
          let url = `https://www.google.com/maps/dir/?api=1&origin=${currentLat},${currentLng}&destination=${mapsDestination}&travelmode=walking`;
          window.location.href = url;
          setTimeout(() => setLoading(false), 3000);
          return;
        }
      }

      // 3. Distance check and Waypoint calc
      const straightDistM = calcDistance(currentLat, currentLng, goalLat, goalLng);
      const targetStraightSumM = targetDistanceM / 1.2;
      
      if (mode !== 'roundtrip' && straightDistM >= targetStraightSumM) {
        alert(`目的地への直線距離（約${(straightDistM/1000).toFixed(1)}km）が設定した目標距離よりも遠いため、遠回りをせず最短経路を表示します。`);
      }

      const waypoint = calculateWaypoint(currentLat, currentLng, goalLat, goalLng, targetDistanceM);

      // 4. Generate URL
      let url = `https://www.google.com/maps/dir/?api=1&origin=${currentLat},${currentLng}&destination=${mapsDestination}&travelmode=walking`;
      
      if (waypoint) {
        url += `&waypoints=${waypoint.lat},${waypoint.lng}`;
      }

      // Automatically redirect to trigger Deep Link
      window.location.href = url;
      
      // Keep loading state as page will unload, or reset after a delay if it stays
      setTimeout(() => setLoading(false), 3000);

    } catch (e) {
      console.error(e);
      if (e.code === 1) {
        showError('位置情報の取得がユーザーによって拒否されました。設定から許可してください。');
      } else {
        showError('ルートの生成に失敗しました: ' + e.message);
      }
      setLoading(false);
    }
  });
});
