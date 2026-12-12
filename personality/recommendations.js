const personalityRecommendations = (() => {
  const hardware = {
    height: { name: '74–88cm 高度調整', description: '依工作姿勢調整桌面高度', need: '桌面高度與打字姿勢' },
    power: { name: '防水下沉式升降電力艙', description: '將供電集中於可收起的電力艙', need: '水花與外露線材' },
    stow: { name: '桌下 8cm 筆電快收滑軌艙', description: '從桌下取放或收起筆電', need: '桌面快速清空' },
    screen: { name: 'Plug & Play 軌道螢幕架', description: '用軌道支撐外接螢幕並釋出桌面', need: '外接螢幕與線材整理' },
    surface: { name: '抗指紋溫潤木紋桌面', description: '提供輕薄筆電或平板的日常使用面', need: '輕量移動辦公' },
    charge: { name: '隱藏式側邊快充插座', description: '在桌側為行動裝置保留充電位置', need: '輕量辦公的充電便利' },
  };
  const rules = {
    A: ['height', 'power'],
    B: ['stow', 'screen'],
    C: ['height', 'power', 'stow', 'screen'],
    D: ['surface', 'charge'],
  };

  const depth = {
    'Q2-W': ['兩人經常同時辦公，需要並肩或對坐且互不干擾', '單人或錯時辦公，需要安靜專注的個人區域'],
    'Q3-W': ['重視專注白光與休憩暖光的切換', '偏好自然溫馨的一般照明'],
    'Q4-W': ['桌面高度及水花、線材是主要痛點', '外接螢幕、文件和清空桌面是主要痛點', '同時在意高度、水花與桌面清空', '偶爾以輕薄筆電或平板工作，沒有外接螢幕'],
    'Q2-L': ['重視家人互動、伴讀與聚餐', '希望公領域能完全放鬆與充電'],
    'Q3-L': ['優先疏通客餐廚動線、擴大視覺空間', '優先整合玄關、電視牆、餐邊與全室收納'],
    'Q4-L': ['想整理占據檯面的咖啡機、氣炸鍋等小家電', '想整理進門用品、掃地機器人及零食酒杯等日用品'],
  };

  function build(answers) {
    const score = personalityScoring.score(answers);
    if (!score) return null;
    const profile = personalityProfiles[score.code];
    const { category } = profile;
    const option = category === 'W' ? answers['Q4-W'] : null;
    const choices = rules[option] ?? [];
    const text = (id, values = depth[id]) => values[personalityScoring.optionKeys.indexOf(answers[id])];
    const needs = [
      ['居家辦公需求', category === 'W'
        ? [text('Q2-W'), text('Q3-W')] : ['公領域留給生活', text('Q2-L')]],
      ['料理與飲食習慣', [text('Q5', ['每週開火至少三次', '偏好外食或少開火料理']),
        text('Q7', ['需要隔離油煙與水氣', '油煙隔離較非主要考量'])]],
      ['空間互動偏好', [text('Q9', ['重視家人與親友共享活動', '重視獨處或各自的生活領域']),
        text('Q10', ['偏好開放視線與多人動線', '偏好保留可切換的隔間'])]],
      ['收納與空間彈性', [text('Q12', ['偏好整面封閉櫃體', '偏好可移動或掛放的收納']),
        text('Q15', ['願意配合穩定格局做固定裝修', '需要因搬家或生活變動保留拆裝彈性']),
        text('Q16', ['偏好預埋隱藏管線', '偏好保留現有水電與可移動走線'])]],
      ['額外生活痛點', [text(`Q4-${category}`), ...(category === 'L' ? [text('Q3-L')] : [])]],
    ].map(([label, details]) => ({ label, text: details.join('。') + '。' }));

    // 原始表格配置始終可查閱，後續提案只使用保留的基礎項目。
    const base = profile.recommendations.map(device => {
      let adjustment = '';
      if (choices.includes(device.office)) adjustment = '由個人化配置涵蓋';
      if (choices.includes('power') && ['liftPower', 'surfacePower'].includes(device.office)) {
        adjustment = '供電配置優先依個人化方案評估，並確認現場水電及安裝條件';
      }
      if (option === 'D' && ['height', 'liftPower', 'screen', 'surfacePower'].includes(device.office)) {
        adjustment = device.office === 'height'
          ? '保留桌面與位置，優先採用簡化配置，避免不必要的升降機構'
          : '配合輕量辦公，優先採用精簡桌面與側邊快充配置';
      }
      return { ...device, adjustment };
    });
    return { profile, breakdown: score.breakdown, needs, base,
      personal: choices.map(key => hardware[key]),
      note: option === 'D' ? '避免不必要的複雜機電升降設備。' : '',
    };
  }

  return { build };
})();
