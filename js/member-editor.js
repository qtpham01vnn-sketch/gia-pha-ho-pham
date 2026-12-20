/**
 * Module Thêm / Sửa Thành Viên Trực Tiếp (CRUD Form)
 * Hỗ trợ tải ảnh chân dung thực tế, tự động tính toán thế hệ cha -> con chuẩn xác
 */
window.GiaPha = window.GiaPha || {};

window.GiaPha.memberEditorModule = (function () {
  let modal, openBtn, closeBtn, form, saveBtn, downloadBtn;
  let avatarFileInput, avatarUrlInput, avatarPreviewContainer, avatarPreviewImg;
  let fatherSelect, motherSelect, generationSelect;
  const MAX_GENERATION = 30;

  function init() {
    modal = document.getElementById('member-editor-modal');
    openBtn = document.getElementById('btn-add-member');
    closeBtn = document.getElementById('editor-modal-close');
    form = document.getElementById('member-editor-form');
    saveBtn = document.getElementById('btn-save-member');
    downloadBtn = document.getElementById('btn-download-json');
    
    avatarFileInput = document.getElementById('field-avatar-file');
    avatarUrlInput = document.getElementById('field-avatar-url');
    avatarPreviewContainer = document.getElementById('avatar-preview-container');
    avatarPreviewImg = document.getElementById('avatar-preview-img');
    fatherSelect = document.getElementById('field-father-id');
    generationSelect = document.getElementById('field-generation');
    motherSelect = document.getElementById('field-mother-id');
    ensureGenerationOptions(MAX_GENERATION);

    const spouseSelect = document.getElementById('field-spouse-id');

    if (openBtn) openBtn.addEventListener('click', () => openNew());
    if (closeBtn) closeBtn.addEventListener('click', close);
    if (saveBtn) saveBtn.addEventListener('click', handleSave);
    if (downloadBtn) downloadBtn.addEventListener('click', downloadCurrentJSON);

    // Xử lý tải ảnh chân dung thực tế
    if (avatarFileInput) {
      avatarFileInput.addEventListener('change', handleAvatarUpload);
    }

    // Tự động tính toán thế hệ khi chọn Cha / Mẹ
    if (fatherSelect) {
      fatherSelect.addEventListener('change', handleFatherChange);
    }
    if (motherSelect) {
      motherSelect.addEventListener('change', handleFatherChange);
    }

    // Nhập file data.json (khôi phục bản sao lưu / chuyển sang máy khác)
    const importBtn = document.getElementById('btn-import-json');
    const importInput = document.getElementById('field-import-json');
    if (importBtn && importInput) {
      importBtn.addEventListener('click', () => importInput.click());
      importInput.addEventListener('change', handleImportJSON);
    }

    // Tự động đồng bộ thế hệ khi chọn Vợ / Chồng
    if (spouseSelect) {
      spouseSelect.addEventListener('change', handleSpouseChange);
    }

    // Xử lý ẩn hiện phần ngày giỗ khi chọn Còn sống / Đã khuất
    const deceasedCheckbox = document.getElementById('field-is-deceased');
    if (deceasedCheckbox) {
      deceasedCheckbox.addEventListener('change', (e) => {
        const memorialSection = document.getElementById('memorial-input-group');
        if (memorialSection) memorialSection.style.display = e.target.checked ? 'block' : 'none';
      });
    }
  }

  // Thêm option "Đời N" cho select thế hệ nếu còn thiếu (form gốc chỉ có đến Đời 6)
  function ensureGenerationOptions(maxGen) {
    if (!generationSelect) return;
    const existing = new Set(Array.from(generationSelect.options).map(o => o.value));
    for (let g = 1; g <= maxGen; g++) {
      if (!existing.has(String(g))) {
        const opt = document.createElement('option');
        opt.value = String(g);
        opt.textContent = `Đời ${g}`;
        generationSelect.appendChild(opt);
      }
    }
  }

  function handleFatherChange() {
    if (!generationSelect) return;
    const parentId = (fatherSelect && fatherSelect.value) || (motherSelect && motherSelect.value);
    if (parentId && window.GiaPha.dataModule) {
      const parent = window.GiaPha.dataModule.getPerson(parentId);
      if (parent && parent.generation) {
        // Con thì luôn luôn bằng thế hệ của Cha + 1
        ensureGenerationOptions(parent.generation + 1);
        generationSelect.value = String(parent.generation + 1);
      }
    }
  }

  function handleSpouseChange() {
    const spouseSel = document.getElementById('field-spouse-id');
    if (!spouseSel || !generationSelect) return;
    const spouseId = spouseSel.value;
    const hasParent = (fatherSelect && fatherSelect.value) || (motherSelect && motherSelect.value);
    if (spouseId && window.GiaPha.dataModule && !hasParent) {
      const spouse = window.GiaPha.dataModule.getPerson(spouseId);
      if (spouse && spouse.generation) {
        // Vợ/Chồng cùng thế hệ với người hôn phối
        generationSelect.value = String(spouse.generation);
      }
    }
  }

  // Thu nhỏ ảnh trước khi lưu (tối đa 320px, JPEG) để không làm đầy bộ nhớ trình duyệt
  const AVATAR_MAX_SIZE = 320;

  function handleAvatarUpload(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      alert('Ảnh quá lớn (trên 15MB). Vui lòng chọn ảnh khác.');
      return;
    }

    const reader = new FileReader();
    reader.onload = function (event) {
      const img = new Image();
      img.onload = function () {
        const scale = Math.min(1, AVATAR_MAX_SIZE / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        setAvatar(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = function () {
        alert('Không đọc được ảnh này. Vui lòng chọn ảnh JPG hoặc PNG.');
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  }

  function setAvatar(dataUrl) {
    if (avatarUrlInput) avatarUrlInput.value = dataUrl;
    if (avatarPreviewImg) avatarPreviewImg.src = dataUrl;
    if (avatarPreviewContainer) avatarPreviewContainer.style.display = 'block';
  }

  function fillSelect(sel, emptyLabel, people, selectedId, labelFn) {
    if (!sel) return;
    sel.innerHTML = '';
    const empty = document.createElement('option');
    empty.value = '';
    empty.textContent = emptyLabel;
    sel.appendChild(empty);
    people.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = labelFn(p);
      if (p.id === selectedId) opt.selected = true;
      sel.appendChild(opt);
    });
  }

  // excludeId: không cho chọn chính mình làm cha/mẹ/vợ chồng
  function populateDropdowns(selectedFatherId = null, selectedMotherId = null, selectedSpouseId = null, excludeId = null) {
    const people = ((window.GiaPha.data && window.GiaPha.data.people) || []).filter(p => p.id !== excludeId);
    const label = (p) => `[Đời ${p.generation || '?'}] ${p.fullName}`;

    fillSelect(document.getElementById('field-father-id'), '-- Không chọn (Thế hệ đầu / Chưa rõ) --',
      people.filter(p => p.gender !== 'female' || p.id === selectedFatherId), selectedFatherId, label);
    fillSelect(document.getElementById('field-mother-id'), '-- Không chọn / Chưa rõ --',
      people.filter(p => p.gender === 'female' || p.id === selectedMotherId), selectedMotherId, label);
    fillSelect(document.getElementById('field-spouse-id'), '-- Không có / Chưa kết hôn --',
      people, selectedSpouseId, label);
  }

  function openNew() {
    if (!modal) modal = document.getElementById('member-editor-modal');
    if (form) form.reset();

    if (avatarPreviewContainer) avatarPreviewContainer.style.display = 'none';
    if (avatarPreviewImg) avatarPreviewImg.src = '';
    if (avatarUrlInput) avatarUrlInput.value = '';

    const titleElem = modal ? modal.querySelector('.modal-header h3') : null;
    if (titleElem) titleElem.innerHTML = '➕ Thêm Thành Viên Mới';

    const people = (window.GiaPha.data && window.GiaPha.data.people) || [];
    let maxNum = 0;
    people.forEach((p) => {
      const match = p.id.match(/\d+/);
      if (match) {
        const num = parseInt(match[0], 10);
        if (num > maxNum) maxNum = num;
      }
    });
    const newId = 'P' + String(maxNum + 1).padStart(3, '0');
    const idField = document.getElementById('field-id');
    if (idField) idField.value = newId;

    populateDropdowns();

    const memorialSection = document.getElementById('memorial-input-group');
    if (memorialSection) memorialSection.style.display = 'none';

    if (modal) modal.classList.add('active', 'open');
    const overlay = document.getElementById('drawer-overlay');
    if (overlay) {
      overlay.classList.add('active', 'show', 'open');
      overlay.onclick = close;
    }
  }

  function close() {
    if (modal) modal.classList.remove('active', 'open');
    const overlay = document.getElementById('drawer-overlay');
    if (overlay) overlay.classList.remove('active', 'show', 'open');
  }

  function handleSave(e) {
    if (e) e.preventDefault();

    const id = document.getElementById('field-id').value.trim();
    const fullName = document.getElementById('field-full-name').value.trim();
    if (!fullName) {
      alert('Vui lòng nhập Họ và Tên thành viên!');
      return;
    }

    const aliasName = document.getElementById('field-alias').value.trim();
    const gender = document.getElementById('field-gender').value;
    const generation = parseInt(document.getElementById('field-generation').value, 10) || 1;
    const familyTitle = document.getElementById('field-family-title').value.trim();
    const birthYear = parseInt(document.getElementById('field-birth-year').value, 10) || null;
    const isDeceased = document.getElementById('field-is-deceased').checked;
    const deathYear = isDeceased ? (parseInt(document.getElementById('field-death-year').value, 10) || null) : null;
    
    let deathDateLunar = null;
    if (isDeceased) {
      const lDay = parseInt(document.getElementById('field-lunar-day').value, 10);
      const lMonth = parseInt(document.getElementById('field-lunar-month').value, 10);
      if (lDay && lMonth) {
        deathDateLunar = { day: lDay, month: lMonth };
      }
    }

    const burialLocation = document.getElementById('field-burial-location').value.trim();
    const mapsUrl = document.getElementById('field-maps-url').value.trim();
    const biography = document.getElementById('field-biography').value.trim();
    const fatherId = document.getElementById('field-father-id').value || null;
    const motherEl = document.getElementById('field-mother-id');
    const motherId = (motherEl && motherEl.value) || null;
    const spouseId = document.getElementById('field-spouse-id').value || null;
    const childOrderEl = document.getElementById('field-child-order');
    const childOrderInput = childOrderEl ? parseInt(childOrderEl.value, 10) : NaN;
    const avatarUrl = (avatarUrlInput && avatarUrlInput.value) || null;

    if (fatherId === id || motherId === id || spouseId === id) {
      alert('Không thể chọn chính người này làm cha, mẹ hoặc vợ/chồng.');
      return;
    }

    const data = window.GiaPha.data;
    data.relationships = data.relationships || [];
    const getRel = (pid) => {
      let r = data.relationships.find((x) => x.personId === pid);
      if (!r) {
        r = { personId: pid, fatherId: null, motherId: null, spouseIds: [], childrenIds: [] };
        data.relationships.push(r);
      }
      r.spouseIds = r.spouseIds || [];
      r.childrenIds = r.childrenIds || [];
      return r;
    };

    const people = data.people;
    const existing = people.find((p) => p.id === id) || null;
    const hasParent = !!(fatherId || motherId);

    // Thứ tự con: lấy theo ô nhập; nếu bỏ trống thì giữ giá trị cũ, người mới thì xếp cuối hàng anh chị em
    let childOrder;
    if (childOrderInput > 0) {
      childOrder = childOrderInput;
    } else if (existing && existing.childOrder) {
      childOrder = existing.childOrder;
    } else {
      const parentRel = hasParent ? data.relationships.find((r) => r.personId === (fatherId || motherId)) : null;
      childOrder = parentRel ? (parentRel.childrenIds || []).filter((cid) => cid !== id).length + 1 : 1;
    }

    // Chỉ ghi đè các trường có trên form. Các trường khác (role, isFirstBorn, branchName,
    // deathDateSolar...) của người đã có được giữ nguyên.
    const formFields = {
      fullName,
      aliasName,
      gender,
      generation,
      birthYear,
      deathYear,
      deathDateLunar,
      isDeceased,
      childOrder,
      burialLocation,
      mapsUrl,
      biography,
      avatarUrl
    };

    let person;
    if (existing) {
      person = Object.assign(existing, formFields);
      if (familyTitle) person.familyTitle = familyTitle;
    } else {
      const personRole = (spouseId && !hasParent) ? 'spouse_in' : 'member';
      person = Object.assign({
        id,
        isFirstBorn: false,
        role: personRole,
        branchName: null,
        familyTitle: familyTitle || (personRole === 'spouse_in' ? 'Vợ / Chồng' : `Đời thứ ${generation}`)
      }, formFields);
      people.push(person);
    }
    window.GiaPha.peopleMap.set(id, person);

    // Cập nhật quan hệ cha / mẹ: gỡ khỏi cha mẹ cũ nếu đổi, thêm vào cha mẹ mới
    const rel = getRel(id);
    const setParent = (key, newParentId) => {
      const oldParentId = rel[key];
      if (oldParentId && oldParentId !== newParentId) {
        const oldRel = data.relationships.find((r) => r.personId === oldParentId);
        if (oldRel && oldRel.childrenIds) {
          // Chỉ gỡ nếu người này không còn là con qua vai trò cha/mẹ còn lại
          const stillLinked = (key === 'fatherId' ? motherId : fatherId) === oldParentId;
          if (!stillLinked) oldRel.childrenIds = oldRel.childrenIds.filter((cid) => cid !== id);
        }
      }
      rel[key] = newParentId;
      if (newParentId) {
        const pRel = getRel(newParentId);
        if (!pRel.childrenIds.includes(id)) pRel.childrenIds.push(id);
      }
    };
    setParent('fatherId', fatherId);
    setParent('motherId', motherId);

    // Vợ / chồng: thêm hai chiều, KHÔNG xoá các hôn phối khác đã có
    if (spouseId) {
      if (!rel.spouseIds.includes(spouseId)) rel.spouseIds.push(spouseId);
      const spouseRel = getRel(spouseId);
      if (!spouseRel.spouseIds.includes(id)) spouseRel.spouseIds.push(id);
    }

    // Lưu vào máy; nếu lỗi thì đã báo, không báo "thành công"
    const saved = window.GiaPha.dataModule.save();

    // Phát sự kiện cập nhật
    document.dispatchEvent(new CustomEvent('giapha:data-updated', { detail: data }));

    // Cập nhật cây, thống kê, lịch giỗ
    if (window.GiaPha.dataModule && window.GiaPha.treeModule) {
      const tree = window.GiaPha.dataModule.buildFamilyTree();
      if (tree) window.GiaPha.treeModule.render(tree);
    }
    if (window.GiaPha.dashboardModule) window.GiaPha.dashboardModule.updateStats();
    if (window.GiaPha.memorialModule) window.GiaPha.memorialModule.buildMemorialList();

    close();

    // Focus vào thành viên
    setTimeout(() => {
      if (window.GiaPha.treeModule) window.GiaPha.treeModule.focusNode(id);
    }, 600);

    if (saved) alert(`✅ Đã lưu thông tin "${fullName}" vào cây phả hệ!`);
  }

  function openEdit(personId) {
    if (!personId || !window.GiaPha.dataModule) return;
    const person = window.GiaPha.dataModule.getPerson(personId);
    if (!person) return;

    if (!modal) modal = document.getElementById('member-editor-modal');
    if (form) form.reset();

    const titleElem = modal.querySelector('.modal-header h3');
    if (titleElem) titleElem.innerHTML = `✏️ Chỉnh Sửa: <span style="color:var(--accent);">${person.fullName}</span>`;

    const idField = document.getElementById('field-id');
    if (idField) idField.value = person.id;

    const fullNameField = document.getElementById('field-full-name');
    if (fullNameField) fullNameField.value = person.fullName || '';

    const aliasField = document.getElementById('field-alias');
    if (aliasField) aliasField.value = person.aliasName || '';

    const genderField = document.getElementById('field-gender');
    if (genderField) genderField.value = person.gender || 'male';

    const genField = document.getElementById('field-generation');
    ensureGenerationOptions(person.generation || 1);
    if (genField) genField.value = String(person.generation || 1);

    const childOrderField = document.getElementById('field-child-order');
    if (childOrderField) childOrderField.value = person.childOrder || '';

    const titleField = document.getElementById('field-family-title');
    if (titleField) titleField.value = person.familyTitle || '';

    const birthField = document.getElementById('field-birth-year');
    if (birthField) birthField.value = person.birthYear || '';

    const isDeceasedField = document.getElementById('field-is-deceased');
    const deathField = document.getElementById('field-death-year');
    const lunarDayField = document.getElementById('field-lunar-day');
    const lunarMonthField = document.getElementById('field-lunar-month');
    const memorialSection = document.getElementById('memorial-input-group');

    if (isDeceasedField) {
      isDeceasedField.checked = !!person.isDeceased;
      if (memorialSection) memorialSection.style.display = person.isDeceased ? 'block' : 'none';
      if (deathField) deathField.value = person.deathYear || '';
      if (person.deathDateLunar) {
        if (lunarDayField) lunarDayField.value = person.deathDateLunar.day || '';
        if (lunarMonthField) lunarMonthField.value = person.deathDateLunar.month || '';
      }
    }

    const burialField = document.getElementById('field-burial-location');
    if (burialField) burialField.value = person.burialLocation || '';

    const mapsField = document.getElementById('field-maps-url');
    if (mapsField) mapsField.value = person.mapsUrl || '';

    const bioField = document.getElementById('field-biography');
    if (bioField) bioField.value = person.biography || '';

    // Ảnh đại diện
    if (avatarUrlInput) avatarUrlInput.value = person.avatarUrl || '';
    if (person.avatarUrl) {
      if (avatarPreviewImg) avatarPreviewImg.src = person.avatarUrl;
      if (avatarPreviewContainer) avatarPreviewContainer.style.display = 'block';
    } else {
      if (avatarPreviewContainer) avatarPreviewContainer.style.display = 'none';
    }

    // Quan hệ
    const rel = window.GiaPha.dataModule._getRelationship(personId);
    const selectedFatherId = rel ? rel.fatherId : null;
    const selectedMotherId = rel ? rel.motherId : null;
    const selectedSpouseId = (rel && rel.spouseIds && rel.spouseIds[0]) ? rel.spouseIds[0] : null;

    populateDropdowns(selectedFatherId, selectedMotherId, selectedSpouseId, personId);

    // Đóng drawer chi tiết nếu đang mở
    if (window.GiaPha.memberDetailModule) window.GiaPha.memberDetailModule.close();

    if (modal) modal.classList.add('active', 'open');
    const overlay = document.getElementById('drawer-overlay');
    if (overlay) {
      overlay.classList.add('active', 'show', 'open');
      overlay.onclick = close;
    }
  }

  function deleteMember(personId) {
    if (!personId || !window.GiaPha.dataModule) return;
    const person = window.GiaPha.dataModule.getPerson(personId);
    if (!person) return;

    if (person.role === 'patriarch') {
      alert('Không thể xóa Cụ Khởi Tổ của dòng họ!');
      return;
    }

    const confirmDel = confirm(`Bạn có chắc chắn muốn xóa thành viên "${person.fullName}" khỏi cây phả hệ không?`);
    if (!confirmDel) return;

    // 1. Xóa khỏi danh sách people
    window.GiaPha.data.people = window.GiaPha.data.people.filter(p => p.id !== personId);
    window.GiaPha.peopleMap.delete(personId);

    // 2. Xóa khỏi relationships
    window.GiaPha.data.relationships = window.GiaPha.data.relationships.filter(r => r.personId !== personId);
    window.GiaPha.data.relationships.forEach(r => {
      if (r.fatherId === personId) r.fatherId = null;
      if (r.motherId === personId) r.motherId = null;
      r.spouseIds = (r.spouseIds || []).filter(sid => sid !== personId);
      r.childrenIds = (r.childrenIds || []).filter(cid => cid !== personId);
    });

    // 3. Lưu vào máy (nếu lỗi đã báo cho người dùng)
    const saved = window.GiaPha.dataModule.save();

    // 4. Cập nhật UI
    if (window.GiaPha.memberDetailModule) window.GiaPha.memberDetailModule.close();
    if (window.GiaPha.dataModule && window.GiaPha.treeModule) {
      const tree = window.GiaPha.dataModule.buildFamilyTree();
      if (tree) window.GiaPha.treeModule.render(tree);
    }
    if (window.GiaPha.dashboardModule) window.GiaPha.dashboardModule.updateStats();
    if (window.GiaPha.memorialModule) window.GiaPha.memorialModule.buildMemorialList();

    if (saved) alert(`✅ Đã xóa thành viên "${person.fullName}" khỏi cây phả hệ!`);
  }

  function downloadCurrentJSON() {
    if (!window.GiaPha.data) return;
    const jsonStr = JSON.stringify(window.GiaPha.data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'data.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function handleImportJSON(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = ''; // cho phép chọn lại cùng file
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (event) {
      let imported;
      try {
        imported = JSON.parse(event.target.result);
      } catch (err) {
        alert('❌ File không đúng định dạng JSON.');
        return;
      }
      if (!window.GiaPha.dataModule.isValidData(imported)) {
        alert('❌ File không phải dữ liệu gia phả (thiếu danh sách "people" hoặc "relationships").');
        return;
      }
      const ok = confirm(`Nhập file "${file.name}" (${imported.people.length} người)?\n\n` +
        'Dữ liệu hiện tại trên máy này sẽ được THAY THẾ. Nên bấm "Tải file data.json" để sao lưu trước.');
      if (!ok) return;

      if (window.GiaPha.dataModule.replaceData(imported)) {
        alert('✅ Đã nhập dữ liệu. Trang sẽ tải lại.');
        location.reload();
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  return { init, openNew, openEdit, deleteMember, close, downloadCurrentJSON };
})();
