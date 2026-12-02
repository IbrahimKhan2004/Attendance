import { fetchWithAuth } from '../core/api.js';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export class AdminModule {
  constructor() {
    this.container = document.getElementById('adminContainer');
    this.users = [];
    this.allAttendance = [];
    this.ttDay = 1; // which day is currently open in the Timetable editor
    this.openSections = new Set(['sec_semesterControl', 'sec_collegeInfo', 'sec_offDays', 'sec_holidays', 'sec_subjects', 'sec_periods', 'sec_timetable', 'sec_syllabus', 'sec_addStudent']); // which accordion sections stay expanded across re-renders (all open by default, chevrons still collapse)
    this.tab = 'overview'; // which admin tab is showing
    this._sylOpen = new Set(); // which syllabus subject cards are expanded
    try { this.tab = sessionStorage.getItem('adminTab') || 'overview'; } catch (e) {}
  }

  toggleSection(id) {
    const body = document.getElementById(id);
    const chevron = document.getElementById(id + '_chevron');
    if (!body) return;
    const isOpen = body.style.display !== 'none';
    body.style.display = isOpen ? 'none' : 'block';
    if (chevron) chevron.style.transform = isOpen ? 'rotate(-90deg)' : 'rotate(0deg)';
    if (isOpen) this.openSections.delete(id);
    else this.openSections.add(id);
  }

  sectionState(id) {
    const isOpen = this.openSections.has(id);
    return { display: isOpen ? 'block' : 'none', rotate: isOpen ? 'rotate(0deg)' : 'rotate(-90deg)' };
  }

  async onShow() {
    await this.fetchData();
    this.render();
    this.renderSemesterControl();
    this._syncUI();
    if (this._base === undefined) this._base = JSON.stringify(window.globalConfig); // baseline for the unsaved-changes bar
    this._updateSaveBar();
  }

  async fetchData() {
    try {
      const usersRes = await fetchWithAuth('/auth/users');
      if (usersRes.ok) this.users = await usersRes.json();

      const attRes = await fetchWithAuth('/attendance/all');
      if (attRes.ok) this.allAttendance = await attRes.json();
    } catch (e) {
      console.error('Error fetching admin data', e);
    }
  }

  render() {
    const gc = window.globalConfig || {};
    if (!gc.subjects) gc.subjects = [];
    if (!gc.periods) gc.periods = [];
    if (!gc.timetable) gc.timetable = {};
    if (!gc.syllabus) gc.syllabus = [];
    window.globalConfig = gc;

    const offDays = (gc.offDays || []).map(Number);
    gc.offDays = offDays;

    // backfill: older periods saved without a `slot` identifier broke attendance keys ("undefined (time)")
    gc.periods.forEach((p, i) => {
      if (!p.slot) p.slot = p.label || String(i + 1);
    });
    const holidays = gc.holidays || [];
    const subjects = gc.subjects;
    const periods = gc.periods;
    const syllabus = gc.syllabus;

    const esc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const card = 'background:var(--surface); border-radius:14px; padding:14px; margin-bottom:12px;';
    const h4 = 'margin:0 0 10px; font-size:0.9rem;';
    const inp = 'background:var(--card); color:white; border:none; border-radius:10px; padding:10px 12px; font-size:0.85rem; box-sizing:border-box; min-width:0;';
    const btnP = 'background:var(--accent); color:white; border:none; border-radius:10px; padding:9px 14px; font-weight:700; font-size:0.8rem; cursor:pointer;';
    const btnO = 'background:transparent; color:var(--accent); border:1px solid var(--accent); border-radius:10px; padding:9px 14px; font-weight:700; font-size:0.8rem; cursor:pointer;';
    const btnG = 'background:var(--card); color:white; border:none; border-radius:10px; padding:9px 14px; font-weight:600; font-size:0.8rem; cursor:pointer;';
    const btnD = 'background:rgba(255,69,58,0.15); color:var(--red); border:none; border-radius:10px; padding:9px 14px; font-weight:700; font-size:0.8rem; cursor:pointer;';
    const ico = 'background:none; border:none; color:var(--muted); font-size:1rem; padding:4px 6px; cursor:pointer;';
    const muted = 'font-size:0.75rem; color:var(--muted);';
    const WD = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

    let lastMonth = '';
    const holidaysHtml = holidays.map((h, i) => {
      const month = (h.date || '').slice(0, 7);
      const mDate = new Date(month + '-01T00:00:00');
      const head = month && month !== lastMonth && !isNaN(mDate) ? `<div class="hol-head" style="font-size:0.7rem; font-weight:700; letter-spacing:0.06em; color:var(--muted); margin:0.9rem 0 0.2rem;">${mDate.toLocaleString('en', { month: 'long', year: 'numeric' }).toUpperCase()}</div>` : '';
      lastMonth = month;
      const d = new Date((h.date || '') + 'T00:00:00');
      const ok = !isNaN(d);
      return head + `
        <div class="hol-row" data-hi="${i}" style="display:flex; align-items:center; gap:10px; padding:8px 0; border-bottom:1px solid var(--border);">
          <label style="position:relative; width:46px; flex:none; text-align:center; background:var(--card); border-radius:9px; padding:4px 0; cursor:pointer;">
            <span id="holidayChipWd_${i}" style="display:block; font-size:0.6rem; color:var(--muted);">${ok ? WD[d.getDay()] : '—'}</span>
            <b id="holidayChipDay_${i}" style="display:block; font-size:1rem;">${ok ? String(d.getDate()).padStart(2, '0') : '--'}</b>
            <input type="date" id="holidayDate_${i}" value="${esc(h.date)}" onchange="window.adminModule.refreshHolidayChip(${i})" style="position:absolute; inset:0; width:100%; height:100%; opacity:0; cursor:pointer; color-scheme:dark;">
          </label>
          <input type="text" id="holidayName_${i}" value="${esc(h.name)}" style="flex:1; min-width:0; background:transparent; border:none; color:white; font-size:0.9rem; padding:6px 0;">
          <div style="display:flex; flex:none;">
            ${i > 0 ? `<button onclick="window.adminModule.swapHoliday(${i}, -1)" style="${ico}">↑</button>` : ''}
            ${i < holidays.length - 1 ? `<button onclick="window.adminModule.swapHoliday(${i}, 1)" style="${ico}">↓</button>` : ''}
            <button onclick="window.adminModule.deleteHoliday(${i})" style="${ico}">🗑</button>
          </div>
        </div>`;
    }).join('');

    const subjectsHtml = subjects.map((sub, i) => `
      <span style="display:inline-flex; align-items:center; gap:6px; background:var(--card); padding:6px 11px; border-radius:16px; font-size:0.85rem; margin:0 6px 8px 0;">${esc(sub)}
        <button onclick="window.adminModule.deleteSubject(${i})" style="background:none; border:none; color:var(--muted); cursor:pointer; padding:0; font-size:0.75rem;">✕</button>
      </span>`).join('');

    const periodsHtml = periods.map((pd, i) => `
      <div style="display:flex; gap:6px; align-items:center; padding:7px 0; border-bottom:1px solid var(--border);">
        <input type="text" id="pdLabel_${i}" value="${esc(pd.label ?? (i + 1))}" placeholder="#" style="${inp} width:40px; padding:8px 4px; text-align:center; font-weight:700;">
        <input type="time" id="pdStart_${i}" value="${esc(pd.start || '')}" style="${inp} flex:1; color-scheme:dark;">
        <span style="color:var(--muted);">–</span>
        <input type="time" id="pdEnd_${i}" value="${esc(pd.end || '')}" style="${inp} flex:1; color-scheme:dark;">
        <button onclick="window.adminModule.deletePeriod(${i})" style="${ico}">🗑</button>
      </div>`).join('');

    const dayPills = DAY_NAMES.map((dn, i) => offDays.includes(i)
      ? `<div style="flex:1; text-align:center; padding:8px 0; border-radius:9px; background:var(--card); color:var(--muted); font-size:0.75rem; font-weight:600; opacity:0.35;">${dn}</div>`
      : `<button onclick="window.adminModule.selectTTDay(${i})" style="flex:1; border:none; padding:8px 0; border-radius:9px; font-size:0.75rem; font-weight:600; cursor:pointer; background:${i === this.ttDay ? 'var(--accent)' : 'var(--card)'}; color:${i === this.ttDay ? 'white' : 'var(--muted)'};">${dn}</button>`).join('');

    const syllabusHtml = syllabus.length === 0
      ? `<div style="${card} text-align:center; color:var(--muted); padding:30px 14px; font-size:0.85rem;">No syllabus yet.<br>Add a subject or import from JSON.</div>`
      : syllabus.map((sy, si) => `
        <details data-si="${si}" ${this._sylOpen.has(si) ? 'open' : ''} ontoggle="window.adminModule.sylToggle(${si}, this.open)" style="${card}">
          <summary style="cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;">
            <b style="font-size:0.9rem;">${esc(sy.subject) || 'New subject'}</b>
            <span style="${muted}">${(sy.units || []).length} units ▾</span>
          </summary>
          <div style="margin-top:12px;">
            <div style="display:flex; gap:8px; margin-bottom:8px;">
              <input type="text" id="sylSubject_${si}" value="${esc(sy.subject)}" placeholder="Subject" style="${inp} flex:1;">
              <button onclick="window.adminModule.deleteSyllabusSubject(${si})" style="${btnD}">Delete</button>
            </div>
            ${(sy.units || []).map((u, ui) => `
              <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; padding:6px 0; border-top:1px solid var(--border);">
                <input type="text" id="sylUnitTitle_${si}_${ui}" value="${esc(u.title)}" placeholder="Unit title" style="${inp} flex:1; min-width:110px;">
                <input type="text" id="sylUnitDesc_${si}_${ui}" value="${esc(u.desc)}" placeholder="Description" style="${inp} flex:2; min-width:140px;">
                <button onclick="window.adminModule.deleteSyllabusUnit(${si},${ui})" style="${ico}">✕</button>
              </div>`).join('')}
            <button onclick="window.adminModule.addSyllabusUnit(${si})" style="${btnG} width:100%; margin-top:8px;">+ Add Unit</button>
          </div>
        </details>`).join('');

    const studentsHtml = this.users.map(u => {
      const ua = (this.allAttendance || []).find(a => a.user && a.user.username === u.username);
      const total = ua ? ua.attendance.reduce((sum, d) => sum + d.records.length, 0) : 0;
      const present = ua ? ua.attendance.reduce((sum, d) => sum + d.records.filter(r => r.status === 'present').length, 0) : 0;
      const pct = total === 0 ? 0 : Math.round((present / total) * 100);
      const col = total === 0 ? 'var(--muted)' : pct >= 75 ? 'var(--green)' : pct >= 65 ? 'var(--yellow)' : 'var(--red)';
      const label = total === 0 ? 'No data' : pct >= 75 ? 'Safe' : pct >= 65 ? 'Below 75%' : 'Low';
      return `
        <div style="${card}">
          <div style="display:flex; align-items:center; gap:10px;">
            <span style="width:36px; height:36px; border-radius:50%; background:var(--card); display:inline-flex; align-items:center; justify-content:center; font-weight:700; flex:none;">${esc((u.username || '?')[0]).toUpperCase()}</span>
            <div style="flex:1; min-width:0;">
              <div style="font-weight:600;">${esc(u.username)}</div>
              <div style="display:flex; align-items:center; gap:8px; margin-top:4px;">
                <span style="height:6px; width:90px; background:var(--card); border-radius:4px; overflow:hidden; display:inline-block;"><i style="display:block; height:100%; width:${pct}%; background:${col};"></i></span>
                <span style="${muted}">${total === 0 ? 'no classes yet' : `${pct}% · ${present}/${total}`}</span>
              </div>
            </div>
            <span style="font-size:0.7rem; padding:3px 9px; border-radius:20px; font-weight:600; color:${col}; background:var(--card);">${label}</span>
          </div>
          <div style="display:flex; gap:8px; margin-top:10px;">
            <button onclick="window.adminModule.editStudent('${u._id}', 'username')" style="${btnG} flex:1;">Rename</button>
            <button onclick="window.adminModule.editStudent('${u._id}', 'password')" style="${btnG} flex:1;">Password</button>
            <button onclick="window.adminModule.deleteStudent('${u._id}')" style="${btnD} flex:1;">Delete</button>
          </div>
        </div>`;
    }).join('');

    this.container.innerHTML = `
      <style>#adminContainer input[type=time] { font-family: inherit; font-size: 0.8rem; } #adminContainer input[type=time]::-webkit-calendar-picker-indicator { display: none; }</style>
      <h2 style="margin: 1rem 0 0.75rem;">Admin</h2>

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:12px;">
        <div style="background:var(--surface); border-radius:14px; padding:12px 14px;"><b style="display:block; font-size:1.4rem;">${this.users.length}</b><span style="${muted}">Students</span></div>
        <div style="background:var(--surface); border-radius:14px; padding:12px 14px;"><b style="display:block; font-size:1.4rem;">${holidays.length}</b><span style="${muted}">Holidays</span></div>
      </div>

      <div style="display:flex; background:var(--surface); border-radius:10px; padding:3px; margin-bottom:1rem;">
        ${['overview', 'schedule', 'holidays', 'syllabus', 'students'].map(t => `<button id="admTab_${t}" onclick="window.adminModule.showTab('${t}')" style="${this._tabStyle(t)}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}
      </div>

      <div id="admPane_overview" style="${this._paneStyle('overview')}">
        <div style="${card}"><div id="semesterStatusArea">${this._semHtml || '<span style="' + muted + '">Loading semester status...</span>'}</div></div>

        <div style="${card}">
          <h4 style="${h4}">College &amp; Section</h4>
          <input type="text" id="confCollege" value="${esc(gc.collegeName)}" placeholder="College Name" style="${inp} width:100%; margin-bottom:8px;">
          <div style="display:flex; gap:8px; margin-bottom:8px;">
            <input type="text" id="confLocation" value="${esc(gc.location)}" placeholder="Location" style="${inp} flex:1;">
            <input type="text" id="confYear" value="${esc(gc.year)}" placeholder="Year" style="${inp} flex:1;">
          </div>
          <input type="text" id="confSection" value="${esc(gc.sectionName)}" placeholder="Section" style="${inp} width:100%;">
        </div>

        <div style="${card}">
          <h4 style="${h4}">Off Days <span style="${muted} font-weight:400;">· tap to mark a day as OFF</span></h4>
          <div style="display:flex; gap:6px;">
            ${DAY_NAMES.map((dn, i) => `
              <label style="flex:1; text-align:center; padding:9px 0; border-radius:9px; font-size:0.75rem; font-weight:600; cursor:pointer; background:${offDays.includes(i) ? 'var(--accent)' : 'var(--card)'}; color:${offDays.includes(i) ? 'white' : 'var(--muted)'};">
                <input type="checkbox" id="offDay_${i}" value="${i}" ${offDays.includes(i) ? 'checked' : ''} onchange="window.adminModule.toggleOffDay(${i}, this.checked)" style="display:none;">${dn}
              </label>`).join('')}
          </div>
        </div>
      </div>

      <div id="admPane_schedule" style="${this._paneStyle('schedule')}">
        <div style="${card}">
          <h4 style="${h4}">Subjects <span style="${muted} font-weight:400;">· ${subjects.length}</span></h4>
          <div id="subjectsChips">${subjectsHtml}</div>
          <div style="display:flex; gap:8px;">
            <input type="text" id="newSubjectInput" placeholder="e.g. DBMS" style="${inp} flex:1;">
            <button onclick="window.adminModule.addSubject()" style="${btnP}">+ Add</button>
          </div>
        </div>

        <div style="${card}">
          <h4 style="${h4}">Periods <span style="${muted} font-weight:400;">· same every day</span></h4>
          <div id="periodsList">${periodsHtml}</div>
          <button onclick="window.adminModule.addPeriod()" style="${btnG} width:100%; margin-top:10px;">+ Add Period</button>
        </div>

        <div style="${card}">
          <h4 style="${h4}">Timetable</h4>
          <div style="display:flex; gap:6px; margin-bottom:10px;">${dayPills}</div>
          <div id="ttDayEditor">
            ${offDays.includes(this.ttDay) ? `<p style="color:var(--muted); font-size:0.85rem;">This day is OFF.</p>` : this.renderTTDayEditor(gc)}
          </div>
          <button onclick="window.adminModule.openImportModal()" style="${btnO} width:100%; margin-top:10px;">⇪ Import Timetable JSON</button>
        </div>
        <div id="jsonImportModal" style="display:none; position:fixed; inset:0; background:rgba(0,0,0,0.6); z-index:1000; align-items:center; justify-content:center; padding:1rem;">
          <div style="background:var(--surface); border:1px solid var(--border); border-radius:12px; padding:1.25rem; max-width:640px; width:100%; max-height:85vh; overflow-y:auto;">
            <h3 style="margin-top:0;">Import Timetable JSON</h3>
            <p style="font-size:0.8rem; color:var(--muted);">Paste a JSON in the format below. This will replace Subjects, Periods, Off Days and the whole Timetable. Use the "Copy AI Prompt" button to get a prompt you can give to any AI to generate this JSON for your own timetable/timetable image.</p>
            <div style="display:flex; gap:0.5rem; margin:0.75rem 0;">
              <button onclick="window.adminModule.copyImportPrompt()" style="flex:1; background:var(--bg); border:1px solid var(--border); color:white; padding:8px; border-radius:6px; font-weight:600;">📋 Copy AI Prompt</button>
              <button onclick="window.adminModule.showImportExample()" style="flex:1; background:var(--bg); border:1px solid var(--border); color:white; padding:8px; border-radius:6px; font-weight:600;">Load Example</button>
            </div>
            <textarea id="jsonImportInput" placeholder='Paste JSON here...' style="width:100%; min-height:220px; background:var(--bg); color:white; border:1px solid var(--border); border-radius:6px; padding:8px; font-family:var(--font-mono,monospace); font-size:0.8rem;"></textarea>
            <div id="jsonImportError" style="color:var(--accent2); font-size:0.8rem; margin-top:0.5rem;"></div>
            <div style="display:flex; gap:0.5rem; margin-top:0.75rem;">
              <button onclick="window.adminModule.closeImportModal()" style="flex:1; background:var(--bg); border:1px solid var(--border); color:white; padding:8px; border-radius:6px;">Cancel</button>
              <button onclick="window.adminModule.applyImportJson()" style="flex:1; background:var(--accent); border:none; color:white; padding:8px; border-radius:6px; font-weight:700;">Apply</button>
            </div>
          </div>
        </div>
      </div>

      <div id="admPane_holidays" style="${this._paneStyle('holidays')}">
        <div style="display:flex; gap:8px; margin-bottom:10px;">
          <button onclick="window.adminModule.openHolidayImportModal()" style="${btnO} flex:1;">⇪ Import JSON</button>
          <button onclick="window.adminModule.addHoliday()" style="${btnO} flex:1;">+ Add</button>
        </div>
        <div style="${card}">
          <h4 style="${h4}">Holidays <span style="${muted} font-weight:400;">· ${holidays.length}</span></h4>
          <input type="text" id="holidaySearch" oninput="window.adminModule.filterHolidays(this.value)" placeholder="🔍 Search holiday…" style="${inp} width:100%;">
          <div id="holidaysList" style="margin-top:4px;">
            ${holidaysHtml || `<div style="text-align:center; color:var(--muted); padding:26px 0; font-size:0.85rem;">No holidays yet.<br>Add one or import from JSON.</div>`}
          </div>
        </div>
        <div id="holidayImportModal" style="display:none; position:fixed; inset:0; background:rgba(0,0,0,0.6); z-index:1000; align-items:center; justify-content:center; padding:1rem;">
          <div style="background:var(--surface); border:1px solid var(--border); border-radius:12px; padding:1.25rem; max-width:640px; width:100%; max-height:85vh; overflow-y:auto;">
            <h3 style="margin-top:0;">Import Holidays JSON</h3>
            <p style="font-size:0.8rem; color:var(--muted);">Paste a JSON holiday list in the format below. Ranges (e.g. a 3-day festival) are expanded into one entry per date automatically. This <b>adds to</b> the current holiday list (a date already present is overwritten by the import). Use "Copy AI Prompt" to get a prompt for generating this from your college's official holiday circular/PDF/image.</p>
            <div style="display:flex; gap:0.5rem; margin:0.75rem 0;">
              <button onclick="window.adminModule.copyHolidayImportPrompt()" style="flex:1; background:var(--bg); border:1px solid var(--border); color:white; padding:8px; border-radius:6px; font-weight:600;">📋 Copy AI Prompt</button>
              <button onclick="window.adminModule.showHolidayImportExample()" style="flex:1; background:var(--bg); border:1px solid var(--border); color:white; padding:8px; border-radius:6px; font-weight:600;">Load Example</button>
            </div>
            <textarea id="holidayImportInput" placeholder='Paste JSON here...' style="width:100%; min-height:220px; background:var(--bg); color:white; border:1px solid var(--border); border-radius:6px; padding:8px; font-family:var(--font-mono,monospace); font-size:0.8rem;"></textarea>
            <div id="holidayImportError" style="color:var(--accent2); font-size:0.8rem; margin-top:0.5rem;"></div>
            <div style="display:flex; gap:0.5rem; margin-top:0.75rem;">
              <button onclick="window.adminModule.closeHolidayImportModal()" style="flex:1; background:var(--bg); border:1px solid var(--border); color:white; padding:8px; border-radius:6px;">Cancel</button>
              <button onclick="window.adminModule.applyHolidayImportJson()" style="flex:1; background:var(--accent); border:none; color:white; padding:8px; border-radius:6px; font-weight:700;">Apply</button>
            </div>
          </div>
        </div>
      </div>

      <div id="admPane_syllabus" style="${this._paneStyle('syllabus')}">
        <div style="display:flex; gap:8px; margin-bottom:10px;">
          <button onclick="window.adminModule.openSyllabusImportModal()" style="${btnO} flex:1;">⇪ Import JSON</button>
          <button onclick="window.adminModule.addSyllabusSubject()" style="${btnO} flex:1;">+ Subject</button>
        </div>
        <div id="syllabusEditor">${syllabusHtml}</div>
        <div id="syllabusImportModal" style="display:none; position:fixed; inset:0; background:rgba(0,0,0,0.6); z-index:1000; align-items:center; justify-content:center; padding:1rem;">
          <div style="background:var(--surface); border:1px solid var(--border); border-radius:12px; padding:1.25rem; max-width:640px; width:100%; max-height:85vh; overflow-y:auto;">
            <h3 style="margin-top:0;">Import Syllabus JSON</h3>
            <p style="font-size:0.8rem; color:var(--muted);">Paste a JSON syllabus in the format below. Subjects with "units" (each unit has a title + list of topics) and lab-style subjects with "practical_exercises" (a flat list) are both supported — this <b>adds to</b> the existing syllabus (doesn't remove subjects already there). Use "Copy AI Prompt" to get a prompt for generating this from your syllabus PDF/notes.</p>
            <div style="display:flex; gap:0.5rem; margin:0.75rem 0;">
              <button onclick="window.adminModule.copySyllabusImportPrompt()" style="flex:1; background:var(--bg); border:1px solid var(--border); color:white; padding:8px; border-radius:6px; font-weight:600;">📋 Copy AI Prompt</button>
              <button onclick="window.adminModule.showSyllabusImportExample()" style="flex:1; background:var(--bg); border:1px solid var(--border); color:white; padding:8px; border-radius:6px; font-weight:600;">Load Example</button>
            </div>
            <textarea id="syllabusImportInput" placeholder='Paste JSON here...' style="width:100%; min-height:220px; background:var(--bg); color:white; border:1px solid var(--border); border-radius:6px; padding:8px; font-family:var(--font-mono,monospace); font-size:0.8rem;"></textarea>
            <div id="syllabusImportError" style="color:var(--accent2); font-size:0.8rem; margin-top:0.5rem;"></div>
            <div style="display:flex; gap:0.5rem; margin-top:0.75rem;">
              <button onclick="window.adminModule.closeSyllabusImportModal()" style="flex:1; background:var(--bg); border:1px solid var(--border); color:white; padding:8px; border-radius:6px;">Cancel</button>
              <button onclick="window.adminModule.applySyllabusImportJson()" style="flex:1; background:var(--accent); border:none; color:white; padding:8px; border-radius:6px; font-weight:700;">Apply</button>
            </div>
          </div>
        </div>
      </div>

      <div id="admPane_students" style="${this._paneStyle('students')}">
        <div style="${card}">
          <h4 style="${h4}">Add Student</h4>
          <div style="display:flex; gap:8px;">
            <input type="text" id="newStudentUsername" placeholder="Username" style="${inp} flex:1;">
            <input type="text" id="newStudentPassword" placeholder="Password" style="${inp} flex:1;">
          </div>
          <button onclick="window.adminModule.addStudent()" style="${btnP} width:100%; margin-top:10px;">Add Student</button>
        </div>
        <div id="studentsList">${studentsHtml || `<div style="text-align:center; color:var(--muted); padding:26px 0; font-size:0.85rem;">No students yet.</div>`}</div>
      </div>

      <div id="admSaveBar" style="position:sticky; bottom:0; z-index:5; padding:12px 0 16px; display:${this.tab === 'students' ? 'none' : 'block'}; background:linear-gradient(transparent, var(--bg) 35%);"></div>
    `;

    window.adminModule = this;
    if (!this._bound) {
      this._bound = true;
      ['input', 'change', 'click'].forEach(ev => this.container.addEventListener(ev, () => setTimeout(() => this._updateSaveBar(), 0)));
    }
    this._updateSaveBar();
  }

  _paneStyle(t) {
    return `display:${this.tab === t ? 'block' : 'none'};`;
  }

  _tabStyle(t) {
    const on = this.tab === t;
    return `flex:1; border:none; border-radius:8px; padding:8px 0; font-size:0.72rem; font-weight:600; cursor:pointer; background:${on ? 'var(--card)' : 'transparent'}; color:${on ? 'white' : 'var(--muted)'};`;
  }

  showTab(t) {
    this.tab = t;
    try { sessionStorage.setItem('adminTab', t); } catch (e) {}
    ['overview', 'schedule', 'holidays', 'syllabus', 'students'].forEach(k => {
      const pane = document.getElementById('admPane_' + k);
      if (pane) pane.style.display = k === t ? 'block' : 'none';
      const btn = document.getElementById('admTab_' + k);
      if (btn) btn.style.cssText = this._tabStyle(k);
    });
    const bar = document.getElementById('admSaveBar');
    if (bar) bar.style.display = t === 'students' ? 'none' : 'block';
  }

  refreshHolidayChip(i) {
    const v = document.getElementById('holidayDate_' + i).value;
    const d = new Date(v + 'T00:00:00');
    const wd = document.getElementById('holidayChipWd_' + i);
    const dy = document.getElementById('holidayChipDay_' + i);
    if (wd) wd.textContent = isNaN(d) ? '—' : ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()];
    if (dy) dy.textContent = isNaN(d) ? '--' : String(d.getDate()).padStart(2, '0');
  }

  sylToggle(si, open) {
    if (open) this._sylOpen.add(si); else this._sylOpen.delete(si);
  }

  filterHolidays(q) {
    q = (q || '').trim().toLowerCase();
    document.querySelectorAll('#holidaysList .hol-row').forEach(r => {
      const n = document.getElementById('holidayName_' + r.dataset.hi);
      r.style.display = !q || (n && n.value.toLowerCase().includes(q)) ? 'flex' : 'none';
    });
    document.querySelectorAll('#holidaysList .hol-head').forEach(h => { h.style.display = q ? 'none' : 'block'; });
  }

  _updateSaveBar() {
    const bar = document.getElementById('admSaveBar');
    if (!bar || this._base === undefined) return;
    this._syncUI();
    const dirty = JSON.stringify(window.globalConfig) !== this._base;
    bar.innerHTML = dirty
      ? `<div onclick="window.adminModule.saveConfig()" style="background:var(--accent); color:white; border-radius:14px; padding:12px 14px; display:flex; justify-content:space-between; align-items:center; font-weight:700; cursor:pointer;"><span>● Unsaved changes</span><span style="background:white; color:var(--accent); border-radius:9px; padding:5px 14px;">Save</span></div>`
      : `<div style="background:var(--surface); color:var(--muted); border-radius:14px; padding:12px 14px; display:flex; justify-content:space-between; font-weight:600;"><span>All changes saved</span><span>✓</span></div>`;
  }

  renderTTDayEditor(gc) {
    const periods = gc.periods || [];
    const subjects = gc.subjects || [];
    if (!gc.timetable) gc.timetable = {};
    if (!gc.timetable[this.ttDay]) gc.timetable[this.ttDay] = [];
    const dayEntries = gc.timetable[this.ttDay];

    if (periods.length === 0) {
      return `<p style="color:var(--muted); font-size:0.85rem;">No periods yet — add periods above first.</p>`;
    }

    const inpS = 'background:var(--card); color:white; border:none; border-radius:10px; padding:9px 10px; font-size:0.8rem; box-sizing:border-box; min-width:0;';
    return periods.map((p, i) => {
      const current = dayEntries[i] || { sub: '', teacher: '' };
      const label = p.label || (i + 1);
      const timeStr = p.start || '';
      return `
        <div style="display:flex; gap:6px; align-items:center; padding:7px 0; border-bottom:1px solid var(--border);">
          <span style="width:44px; flex:none; font-size:0.75rem; color:var(--muted);"><b style="color:white; font-size:0.9rem;">${label}</b><br>${timeStr}</span>
          <select id="ttSub_${i}" onchange="window.adminModule.setTTCell(${i}, 'sub', this.value)" style="${inpS} flex:1;">
            <option value="">-- OFF / Free --</option>
            <option value="LUNCH" ${current.sub === 'LUNCH' ? 'selected' : ''}>LUNCH</option>
            ${subjects.map(s => `<option value="${s}" ${current.sub === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
          <input type="text" id="ttTeacher_${i}" value="${(current.teacher || '').replace(/"/g, '&quot;')}" placeholder="Teacher" oninput="window.adminModule.setTTCell(${i}, 'teacher', this.value)" style="${inpS} flex:1;">
        </div>
      `;
    }).join('');
  }

  openImportModal() {
    const modal = document.getElementById('jsonImportModal');
    if (modal) modal.style.display = 'flex';
  }

  closeImportModal() {
    const modal = document.getElementById('jsonImportModal');
    if (modal) modal.style.display = 'none';
    const err = document.getElementById('jsonImportError');
    if (err) err.textContent = '';
  }

  _importPromptText() {
    return `Give me my weekly college timetable as a JSON object in EXACTLY this format (nothing else, no explanation, no markdown fences):

{
  "section": "BCA-III Section-C",
  "schedule": {
    "Monday": "OFF",
    "Tuesday": [
      {"subject": "DSA", "teacher": "SRC", "start": "11:45 AM", "end": "12:30 PM"},
      {"subject": "DM", "teacher": "PS", "start": "12:30 PM", "end": "1:15 PM"},
      {"subject": "LUNCH", "teacher": null, "start": "2:00 PM", "end": "2:45 PM"}
    ],
    "Wednesday": [ ... same shape ... ],
    "Thursday": "OFF",
    "Friday": [ ... same shape ... ],
    "Saturday": [ ... same shape ... ],
    "Sunday": "OFF"
  }
}

Rules for the AI generating it:
- Use ALL 7 days as keys: Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday.
- A day with no classes must be the string "OFF" (not an empty array).
- A day with classes must be an array of period objects in order, each with "subject", "teacher" (or null), "start" and "end" (12-hour time like "11:45 AM").
- Every period across every working day must have the SAME set of start/end time slots in the SAME order (i.e. period 1 is always the same time range on every working day), so the periods line up as fixed daily slots. Use "LUNCH" as the subject with teacher null for the lunch break.
- Look at my uploaded timetable image/text and fill this in accurately for my actual subjects, teachers and timings.
- Output ONLY the JSON, nothing else.

Now here is my timetable: [paste or describe your timetable / attach the image here]`;
  }

  async copyImportPrompt() {
    const text = this._importPromptText();
    try {
      await navigator.clipboard.writeText(text);
      alert('Prompt copied! Paste it into any AI chat along with your timetable (text or image) to get accurate JSON.');
    } catch (e) {
      // fallback for browsers without clipboard permission
      const ta = document.getElementById('jsonImportInput');
      if (ta) { ta.value = text; ta.select(); }
      alert('Could not auto-copy. The prompt has been placed in the textarea below — select and copy it manually.');
    }
  }

  showImportExample() {
    const example = {
      section: "BCA-III Section-C",
      schedule: {
        Monday: "OFF",
        Tuesday: [
          { subject: "DSA", teacher: "SRC", start: "11:45 AM", end: "12:30 PM" },
          { subject: "DM", teacher: "PS", start: "12:30 PM", end: "1:15 PM" },
          { subject: "SE", teacher: "MR.X", start: "1:15 PM", end: "2:00 PM" },
          { subject: "LUNCH", teacher: null, start: "2:00 PM", end: "2:45 PM" },
          { subject: "DSA LAB", teacher: null, start: "2:45 PM", end: "3:30 PM" },
          { subject: "LIBRARY", teacher: null, start: "3:30 PM", end: "4:15 PM" },
          { subject: "MIS", teacher: "Su.S", start: "4:15 PM", end: "5:00 PM" }
        ],
        Wednesday: [
          { subject: "MIS", teacher: "Su.S", start: "11:45 AM", end: "12:30 PM" },
          { subject: "DM", teacher: "PS", start: "12:30 PM", end: "1:15 PM" },
          { subject: "LIBRARY", teacher: null, start: "1:15 PM", end: "2:00 PM" },
          { subject: "LUNCH", teacher: null, start: "2:00 PM", end: "2:45 PM" },
          { subject: "DSA LAB", teacher: null, start: "2:45 PM", end: "3:30 PM" },
          { subject: "DSA", teacher: "SRC", start: "3:30 PM", end: "4:15 PM" },
          { subject: "SE", teacher: "MR.X", start: "4:15 PM", end: "5:00 PM" }
        ],
        Thursday: "OFF",
        Friday: [
          { subject: "MIS", teacher: "Su.S", start: "11:45 AM", end: "12:30 PM" },
          { subject: "DM", teacher: "PS", start: "12:30 PM", end: "1:15 PM" },
          { subject: "DSA", teacher: "SRC", start: "1:15 PM", end: "2:00 PM" },
          { subject: "LUNCH", teacher: null, start: "2:00 PM", end: "2:45 PM" },
          { subject: "SE", teacher: "MR.X", start: "2:45 PM", end: "3:30 PM" },
          { subject: "DSA LAB", teacher: null, start: "3:30 PM", end: "4:15 PM" },
          { subject: "DSA LAB", teacher: null, start: "4:15 PM", end: "5:00 PM" }
        ],
        Saturday: [
          { subject: "DM", teacher: "PS", start: "11:45 AM", end: "12:30 PM" },
          { subject: "MIS", teacher: "Su.S", start: "12:30 PM", end: "1:15 PM" },
          { subject: "DSA", teacher: "SRC", start: "1:15 PM", end: "2:00 PM" },
          { subject: "LUNCH", teacher: null, start: "2:00 PM", end: "2:45 PM" },
          { subject: "SE", teacher: "MR.X", start: "2:45 PM", end: "3:30 PM" },
          { subject: "DSA LAB", teacher: null, start: "3:30 PM", end: "4:15 PM" },
          { subject: "DSA LAB", teacher: null, start: "4:15 PM", end: "5:00 PM" }
        ],
        Sunday: "OFF"
      }
    };
    const ta = document.getElementById('jsonImportInput');
    if (ta) ta.value = JSON.stringify(example, null, 2);
  }

  _to24h(t) {
    if (!t) return '';
    const s = String(t).trim();
    // already 24h "HH:MM"
    if (/^\d{1,2}:\d{2}$/.test(s)) {
      const [h, m] = s.split(':').map(Number);
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
    const match = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!match) return s;
    let [, h, m, ap] = match;
    h = Number(h);
    ap = ap.toUpperCase();
    if (ap === 'PM' && h !== 12) h += 12;
    if (ap === 'AM' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${m}`;
  }

  applyImportJson() {
    const errEl = document.getElementById('jsonImportError');
    const input = document.getElementById('jsonImportInput');
    if (errEl) errEl.textContent = '';
    let data;
    try {
      data = JSON.parse(input.value);
    } catch (e) {
      if (errEl) errEl.textContent = 'Invalid JSON: ' + e.message;
      return;
    }
    if (!data || typeof data !== 'object' || !data.schedule) {
      if (errEl) errEl.textContent = 'JSON must have a "schedule" object keyed by day name.';
      return;
    }

    const DAY_NAME_TO_IDX = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };
    const schedule = data.schedule;

    // 1. Collect the union of all time slots (by start-end) across working days, in first-seen order
    const slotOrder = []; // [{start,end}]
    const slotKey = (s, e) => `${s}|${e}`;
    const slotIndex = new Map();

    Object.keys(schedule).forEach(dayName => {
      const entries = schedule[dayName];
      if (!Array.isArray(entries)) return;
      entries.forEach(cls => {
        const start = this._to24h(cls.start);
        const end = this._to24h(cls.end);
        const key = slotKey(start, end);
        if (!slotIndex.has(key)) {
          slotIndex.set(key, slotOrder.length);
          slotOrder.push({ start, end });
        }
      });
    });

    if (slotOrder.length === 0) {
      if (errEl) errEl.textContent = 'No class entries found in any day — nothing to import.';
      return;
    }

    // 2. Build periods array from slotOrder
    const periods = slotOrder.map((s, i) => ({ label: String(i + 1), slot: String(i + 1), start: s.start, end: s.end }));

    // 3. Build timetable[dayIdx] aligned to periods, and offDays, and subjects set
    const timetable = {};
    const offDays = [];
    const subjectsSet = new Set();

    Object.keys(schedule).forEach(dayName => {
      const dayIdx = DAY_NAME_TO_IDX[dayName];
      if (dayIdx === undefined) return; // unknown day name, skip
      const entries = schedule[dayName];

      if (entries === 'OFF' || !Array.isArray(entries) || entries.length === 0) {
        offDays.push(dayIdx);
        return;
      }

      const dayArr = new Array(periods.length).fill(null).map(() => ({ sub: '', teacher: '' }));
      entries.forEach(cls => {
        const start = this._to24h(cls.start);
        const end = this._to24h(cls.end);
        const idx = slotIndex.get(slotKey(start, end));
        if (idx === undefined) return;
        dayArr[idx] = { sub: cls.subject || '', teacher: cls.teacher || '' };
        if (cls.subject && cls.subject !== 'LUNCH') subjectsSet.add(cls.subject);
      });
      timetable[dayIdx] = dayArr;
    });

    // 4. Apply to global config
    const gc = window.globalConfig || {};
    if (data.section) gc.sectionName = data.section;
    gc.periods = periods;
    gc.timetable = timetable;
    gc.offDays = [...new Set(offDays)];
    const existingSubjects = new Set(gc.subjects || []);
    subjectsSet.forEach(s => existingSubjects.add(s));
    gc.subjects = [...existingSubjects];
    window.globalConfig = gc;

    // jump the timetable editor to the first working day
    const firstWorking = [1, 2, 3, 4, 5, 6, 0].find(d => !gc.offDays.includes(d));
    if (firstWorking !== undefined) this.ttDay = firstWorking;

    this.closeImportModal();
    this.render();
    alert('Timetable imported! Review it below, then click "Save Global Config" to persist it.');
  }

  openHolidayImportModal() {
    const modal = document.getElementById('holidayImportModal');
    if (modal) modal.style.display = 'flex';
  }

  closeHolidayImportModal() {
    const modal = document.getElementById('holidayImportModal');
    if (modal) modal.style.display = 'none';
    const err = document.getElementById('holidayImportError');
    if (err) err.textContent = '';
  }

  _holidayImportPromptText() {
    return `Give me my official college holiday list as a JSON object in EXACTLY this format (nothing else, no explanation, no markdown fences):

{
  "institution": "School of Management Sciences, Varanasi",
  "holiday_list": [
    {
      "name": "Makar Sankranti",
      "start_date": "15.01.2026",
      "end_date": "15.01.2026",
      "days": ["Thursday"],
      "no_of_days": 1
    },
    {
      "name": "Holi",
      "start_date": "02.03.2026",
      "end_date": "04.03.2026",
      "days": ["Monday", "Tuesday", "Wednesday"],
      "no_of_days": 3
    }
  ],
  "total_holidays": 29,
  "note": "* Subject to the visibility of Moon"
}

Rules for the AI generating it:
- "start_date" and "end_date" must be in DD.MM.YYYY format.
- For a single-day holiday, start_date and end_date are the same, "days" has one weekday, "no_of_days" is 1.
- For a multi-day holiday/festival (e.g. Holi, Durga Pooja, Deepawali), list every calendar day from start_date to end_date, its "days" array must have one weekday name per date in order, and "no_of_days" must match the count.
- "total_holidays" is the sum of "no_of_days" across the whole list.
- Read my uploaded holiday list/circular/image/PDF and fill this in accurately with the real holiday names and dates for my institution and year.
- Output ONLY the JSON, nothing else.

Now here is my holiday list: [paste or describe your holiday list / attach the image or PDF here]`;
  }

  async copyHolidayImportPrompt() {
    const text = this._holidayImportPromptText();
    try {
      await navigator.clipboard.writeText(text);
      alert('Prompt copied! Paste it into any AI chat along with your holiday circular/list (text, image or PDF) to get accurate JSON.');
    } catch (e) {
      const ta = document.getElementById('holidayImportInput');
      if (ta) { ta.value = text; ta.select(); }
      alert('Could not auto-copy. The prompt has been placed in the textarea below — select and copy it manually.');
    }
  }

  showHolidayImportExample() {
    const example = {
      institution: "School of Management Sciences, Varanasi",
      holiday_list: [
        { name: "Makar Sankranti", start_date: "15.01.2026", end_date: "15.01.2026", days: ["Thursday"], no_of_days: 1 },
        { name: "Republic Day", start_date: "26.01.2026", end_date: "26.01.2026", days: ["Monday"], no_of_days: 1 },
        { name: "Holi", start_date: "02.03.2026", end_date: "04.03.2026", days: ["Monday", "Tuesday", "Wednesday"], no_of_days: 3 },
        { name: "Deepawali", start_date: "07.11.2026", end_date: "09.11.2026", days: ["Saturday", "Sunday", "Monday"], no_of_days: 3 }
      ],
      total_holidays: 8,
      note: "* Subject to the visibility of Moon"
    };
    const ta = document.getElementById('holidayImportInput');
    if (ta) ta.value = JSON.stringify(example, null, 2);
  }

  _ddmmyyyyToIso(s) {
    const m = String(s).trim().match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})$/);
    if (!m) return null;
    const [, d, mo, y] = m;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  _expandDateRange(startIso, endIso) {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const out = [];
    let cur = new Date(startIso + 'T00:00:00');
    const end = new Date(endIso + 'T00:00:00');
    if (isNaN(cur) || isNaN(end)) return out;
    while (cur <= end) {
      const iso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
      out.push({ date: iso, day: days[cur.getDay()] });
      cur.setDate(cur.getDate() + 1);
    }
    return out;
  }

  applyHolidayImportJson() {
    const errEl = document.getElementById('holidayImportError');
    const input = document.getElementById('holidayImportInput');
    if (errEl) errEl.textContent = '';
    let data;
    try {
      data = JSON.parse(input.value);
    } catch (e) {
      if (errEl) errEl.textContent = 'Invalid JSON: ' + e.message;
      return;
    }
    if (!data || !Array.isArray(data.holiday_list)) {
      if (errEl) errEl.textContent = 'JSON must have a "holiday_list" array.';
      return;
    }

    const expanded = [];
    const skipped = [];
    data.holiday_list.forEach(h => {
      const startIso = this._ddmmyyyyToIso(h.start_date);
      const endIso = this._ddmmyyyyToIso(h.end_date || h.start_date);
      if (!startIso || !endIso) { skipped.push(h.name || '(unnamed)'); return; }
      const dates = this._expandDateRange(startIso, endIso);
      dates.forEach(d => expanded.push({ name: h.name || 'Holiday', date: d.date, day: d.day }));
    });

    if (expanded.length === 0) {
      if (errEl) errEl.textContent = 'No valid holiday entries found (check date format DD.MM.YYYY).';
      return;
    }

    expanded.sort((a, b) => a.date.localeCompare(b.date));

    const gc = window.globalConfig || {};
    gc.holidays = [...(gc.holidays || []).filter(h => !expanded.some(e => e.date === h.date)), ...expanded].sort((x, y) => x.date.localeCompare(y.date));
    window.globalConfig = gc;

    this.closeHolidayImportModal();
    this.render();
    let msg = `Imported ${expanded.length} holiday date(s) from ${data.holiday_list.length} entr${data.holiday_list.length === 1 ? 'y' : 'ies'}.`;
    if (skipped.length) msg += ` Skipped ${skipped.length} with bad dates: ${skipped.join(', ')}.`;
    msg += ' Click "Save Global Config" to persist it.';
    alert(msg);
  }

  openSyllabusImportModal() {
    const modal = document.getElementById('syllabusImportModal');
    if (modal) modal.style.display = 'flex';
  }

  closeSyllabusImportModal() {
    const modal = document.getElementById('syllabusImportModal');
    if (modal) modal.style.display = 'none';
    const err = document.getElementById('syllabusImportError');
    if (err) err.textContent = '';
  }

  _syllabusImportPromptText() {
    return `Give me the syllabus for my subjects as a JSON object in EXACTLY this format (nothing else, no explanation, no markdown fences):

{
  "subjects": {
    "Data Structure and Algorithms": {
      "units": {
        "Unit 1": {
          "title": "Introduction",
          "topics": ["Definition of Data Structures", "Types of Data Structures", "Asymptotic Notations"]
        },
        "Unit 2": {
          "title": "Array and Linked List",
          "topics": ["Array: Definition", "Singly Linked List", "Doubly Linked List"]
        }
      }
    },
    "Data Structure and Algorithms Lab": {
      "practical_exercises": [
        { "no": 1, "exercise": "Perform basic operations (traverse, insert, delete, update, search) on a single dimensional array." },
        { "no": 2, "exercise": "Implement stack using array." }
      ]
    }
  }
}

Rules for the AI generating it:
- Top-level key is "subjects", an object keyed by subject name.
- A THEORY subject has a "units" object keyed by "Unit 1", "Unit 2", etc, each with a "title" and a "topics" array (list of topic strings covered in that unit).
- A LAB/PRACTICAL subject (name usually ends with "Lab") has a "practical_exercises" array instead of "units" — each item has "no" (exercise number) and "exercise" (description text). It does NOT have "units".
- A subject must have EITHER "units" OR "practical_exercises", never both, never neither.
- Read my uploaded syllabus PDF/notes and fill this in accurately for my actual subjects, units and topics (or lab exercises).
- Output ONLY the JSON, nothing else.

Now here is my syllabus: [paste or describe your syllabus / attach the PDF or image here]`;
  }

  async copySyllabusImportPrompt() {
    const text = this._syllabusImportPromptText();
    try {
      await navigator.clipboard.writeText(text);
      alert('Prompt copied! Paste it into any AI chat along with your syllabus PDF/notes to get accurate JSON.');
    } catch (e) {
      const ta = document.getElementById('syllabusImportInput');
      if (ta) { ta.value = text; ta.select(); }
      alert('Could not auto-copy. The prompt has been placed in the textarea below — select and copy it manually.');
    }
  }

  showSyllabusImportExample() {
    const example = {
      subjects: {
        "Software Engineering": {
          units: {
            "Unit 1": {
              title: "Introduction",
              topics: ["Software Engineering Definition", "Need for Software Engineering", "SDLC Models", "Waterfall Model", "Agile Software Development"]
            },
            "Unit 2": {
              title: "Software Requirements Engineering",
              topics: ["Functional Requirements", "Non-Functional Requirements", "Requirements Elicitation and Analysis", "COCOMO"]
            }
          }
        },
        "Data Structure and Algorithms Lab": {
          practical_exercises: [
            { no: 1, exercise: "Perform basic operations (traverse, insert, delete, update, search) on a single dimensional array." },
            { no: 2, exercise: "Perform basic operations (traverse, insert, delete, update, search) on Linked List." },
            { no: 3, exercise: "Implement stack using array." }
          ]
        }
      }
    };
    const ta = document.getElementById('syllabusImportInput');
    if (ta) ta.value = JSON.stringify(example, null, 2);
  }

  applySyllabusImportJson() {
    const errEl = document.getElementById('syllabusImportError');
    const input = document.getElementById('syllabusImportInput');
    if (errEl) errEl.textContent = '';
    let data;
    try {
      data = JSON.parse(input.value);
    } catch (e) {
      if (errEl) errEl.textContent = 'Invalid JSON: ' + e.message;
      return;
    }
    if (!data || typeof data !== 'object' || !data.subjects || typeof data.subjects !== 'object') {
      if (errEl) errEl.textContent = 'JSON must have a "subjects" object keyed by subject name.';
      return;
    }

    const gc = window.globalConfig || {};
    if (!Array.isArray(gc.syllabus)) gc.syllabus = [];

    const subjectNames = Object.keys(data.subjects);
    if (subjectNames.length === 0) {
      if (errEl) errEl.textContent = 'No subjects found inside "subjects".';
      return;
    }

    let addedCount = 0;
    let updatedCount = 0;
    const skipped = [];

    subjectNames.forEach(name => {
      const src = data.subjects[name];
      if (!src || typeof src !== 'object') { skipped.push(name); return; }

      let units = [];

      if (src.units && typeof src.units === 'object' && !Array.isArray(src.units)) {
        // Theory subject: units keyed "Unit 1" -> {title, topics: []}
        units = Object.keys(src.units).map(unitKey => {
          const u = src.units[unitKey] || {};
          const topics = Array.isArray(u.topics) ? u.topics : [];
          const desc = topics.map(t => `• ${t}`).join('\n');
          return { title: u.title ? `${unitKey}: ${u.title}` : unitKey, desc };
        });
      } else if (Array.isArray(src.practical_exercises)) {
        // Lab subject: flat exercise list -> treat each as a "unit"
        units = src.practical_exercises.map(ex => ({
          title: `Exercise ${ex.no != null ? ex.no : ''}`.trim(),
          desc: ex.exercise || ''
        }));
      } else {
        skipped.push(name);
        return;
      }

      const existingIdx = gc.syllabus.findIndex(s => s.subject === name);
      if (existingIdx >= 0) {
        gc.syllabus[existingIdx].units = units;
        updatedCount++;
      } else {
        gc.syllabus.push({ subject: name, units });
        addedCount++;
      }
    });

    if (addedCount === 0 && updatedCount === 0) {
      if (errEl) errEl.textContent = 'No valid subjects to import (each needs "units" or "practical_exercises").';
      return;
    }

    window.globalConfig = gc;
    this.closeSyllabusImportModal();
    this.render();
    let msg = `Imported syllabus: ${addedCount} new subject(s) added, ${updatedCount} existing subject(s) updated.`;
    if (skipped.length) msg += ` Skipped (invalid shape): ${skipped.join(', ')}.`;
    msg += ' Click "Save Global Config" to persist it.';
    alert(msg);
  }

  toggleOffDay(dayIdx, checked) {
      dayIdx = Number(dayIdx);
      this._syncUI();
      const gc = window.globalConfig;
      if (!gc.offDays) gc.offDays = [];
      gc.offDays = gc.offDays.map(Number);
      if (checked) {
          if (!gc.offDays.includes(dayIdx)) gc.offDays.push(dayIdx);
      } else {
          gc.offDays = gc.offDays.filter(d => d !== dayIdx);
      }
      // if the currently open timetable day just became OFF, jump to the next working day
      if (gc.offDays.includes(Number(this.ttDay))) {
          const nextWorking = [1, 2, 3, 4, 5, 6, 0].find(d => !gc.offDays.includes(d));
          if (nextWorking !== undefined) this.ttDay = nextWorking;
      }
      this.render();
  }

  selectTTDay(dayIdx) {
    this.ttDay = Number(dayIdx);
    this.render();
  }

  setTTCell(periodIdx, field, value) {
    const gc = window.globalConfig;
    if (!gc.timetable[this.ttDay]) gc.timetable[this.ttDay] = [];
    if (!gc.timetable[this.ttDay][periodIdx]) gc.timetable[this.ttDay][periodIdx] = { sub: '', teacher: '' };
    gc.timetable[this.ttDay][periodIdx][field] = value;
    // no full re-render needed for teacher text input; re-render only for subject select to keep UI in sync
    if (field === 'sub') this.render();
  }

  addSubject() {
    const input = document.getElementById('newSubjectInput');
    const val = (input.value || '').trim();
    if (!val) return;
    const gc = window.globalConfig;
    if (!gc.subjects) gc.subjects = [];
    if (gc.subjects.includes(val)) return alert('Subject already exists.');
    gc.subjects.push(val);
    this.render();
  }

  deleteSubject(index) {
    const gc = window.globalConfig;
    gc.subjects.splice(index, 1);
    this.render();
  }

  addPeriod() {
    const gc = window.globalConfig;
    if (!gc.periods) gc.periods = [];
    const n = gc.periods.length + 1;
    gc.periods.push({ label: String(n), slot: String(n), start: '09:00', end: '10:00' });
    this.render();
  }

  deletePeriod(index) {
    const gc = window.globalConfig;
    gc.periods.splice(index, 1);
    // keep each day's timetable entries aligned with the removed period index
    if (gc.timetable) {
      Object.keys(gc.timetable).forEach(day => {
        if (Array.isArray(gc.timetable[day])) gc.timetable[day].splice(index, 1);
      });
    }
    this.render();
  }

  addSyllabusSubject() {
    const gc = window.globalConfig;
    if (!gc.syllabus) gc.syllabus = [];
    gc.syllabus.push({ subject: '', units: [] });
    this.render();
  }

  deleteSyllabusSubject(index) {
    const gc = window.globalConfig;
    gc.syllabus.splice(index, 1);
    this.render();
  }

  addSyllabusUnit(subjectIndex) {
    this._syncUI();
    const gc = window.globalConfig;
    if (!gc.syllabus[subjectIndex].units) gc.syllabus[subjectIndex].units = [];
    gc.syllabus[subjectIndex].units.push({ title: '', desc: '' });
    this.render();
  }

  deleteSyllabusUnit(subjectIndex, unitIndex) {
    this._syncUI();
    const gc = window.globalConfig;
    gc.syllabus[subjectIndex].units.splice(unitIndex, 1);
    this.render();
  }

  _syncUI() {
      const gc = window.globalConfig || {};

      const c1 = document.getElementById('confCollege');
      const c2 = document.getElementById('confLocation');
      const c3 = document.getElementById('confSection');
      const c4 = document.getElementById('confYear');
      if(c1) gc.collegeName = c1.value;
      if(c2) gc.location = c2.value;
      if(c3) gc.sectionName = c3.value;
      if(c4) gc.year = c4.value;

      const offDays = [];
      for (let i = 0; i < 7; i++) {
          const cb = document.getElementById('offDay_' + i);
          if (cb && cb.checked) offDays.push(i);
      }
      gc.offDays = offDays;

      if (gc.holidays) {
          for (let i = 0; i < gc.holidays.length; i++) {
              const nameInput = document.getElementById('holidayName_' + i);
              const dateInput = document.getElementById('holidayDate_' + i);
              if (nameInput) gc.holidays[i].name = nameInput.value;
              if (dateInput) {
                  gc.holidays[i].date = dateInput.value;
                  const d = new Date(gc.holidays[i].date);
                  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
                  if (!isNaN(d)) gc.holidays[i].day = days[d.getDay()];
              }
          }
      }

      if (gc.periods) {
          for (let i = 0; i < gc.periods.length; i++) {
              const labelInput = document.getElementById('pdLabel_' + i);
              const startInput = document.getElementById('pdStart_' + i);
              const endInput = document.getElementById('pdEnd_' + i);
              if (labelInput) { gc.periods[i].label = labelInput.value; gc.periods[i].slot = labelInput.value; }
              if (startInput) gc.periods[i].start = startInput.value;
              if (endInput) gc.periods[i].end = endInput.value;
          }
      }

      if (gc.timetable && gc.timetable[this.ttDay] && gc.periods) {
          for (let i = 0; i < gc.periods.length; i++) {
              const teacherInput = document.getElementById('ttTeacher_' + i);
              if (teacherInput) {
                  if (!gc.timetable[this.ttDay][i]) gc.timetable[this.ttDay][i] = { sub: '', teacher: '' };
                  gc.timetable[this.ttDay][i].teacher = teacherInput.value;
              }
          }
      }

      if (gc.syllabus) {
          for (let si = 0; si < gc.syllabus.length; si++) {
              const subjInput = document.getElementById('sylSubject_' + si);
              if (subjInput) gc.syllabus[si].subject = subjInput.value;
              const units = gc.syllabus[si].units || [];
              for (let ui = 0; ui < units.length; ui++) {
                  const titleInput = document.getElementById(`sylUnitTitle_${si}_${ui}`);
                  const descInput = document.getElementById(`sylUnitDesc_${si}_${ui}`);
                  if (titleInput) units[ui].title = titleInput.value;
                  if (descInput) units[ui].desc = descInput.value;
              }
          }
      }
  }

  addHoliday() {
      this._syncUI();
      if (!window.globalConfig.holidays) window.globalConfig.holidays = [];
      window.globalConfig.holidays.push({ name: 'New Holiday', date: '2026-01-01', day: 'Monday' });
      this.render();
  }

  deleteHoliday(index) {
      this._syncUI();
      window.globalConfig.holidays.splice(index, 1);
      this.render();
  }

  swapHoliday(index, direction) {
      this._syncUI();
      const arr = window.globalConfig.holidays;
      const target = index + direction;
      if (target >= 0 && target < arr.length) {
          const temp = arr[index];
          arr[index] = arr[target];
          arr[target] = temp;
          this.render();
      }
  }

  async saveConfig() {
      try {
          this._syncUI();
          const gc = window.globalConfig || {};

          const res = await fetchWithAuth('/config', {
              method: 'PUT',
              body: JSON.stringify(gc)
          });

          if (res.ok) {
              alert('Configuration saved successfully. Reloading...');
              window.location.reload();
          } else {
              alert('Failed to save config.');
          }
      } catch (e) {
          alert('Error saving configuration.');
      }
  }

  async addStudent() {
      const username = document.getElementById('newStudentUsername').value;
      const password = document.getElementById('newStudentPassword').value;
      if (!username || !password) return alert('Username and Password are required.');

      try {
          const res = await fetchWithAuth('/auth/users', {
              method: 'POST',
              body: JSON.stringify({ username, password, role: 'student' })
          });

          if (res.ok) {
              alert('Student added successfully.');
              await this.onShow(); // Refresh data
          } else {
              const err = await res.json();
              alert(err.message || 'Failed to add student.');
          }
      } catch (e) {
          alert('Error adding student.');
      }
  }

  async renderSemesterControl() {
    const area = document.getElementById('semesterStatusArea');
    if (!area) return;

    try {
      const res = await fetchWithAuth('/semester/active');
      if (res.ok) {
        const activeSemester = await res.json();

        if (activeSemester && activeSemester.status === 'active') {
          area.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div>
                <h4 style="margin:0; font-size:0.9rem;">Semester</h4>
                <span style="font-size:0.75rem; color:var(--muted);">${activeSemester.sectionName} · since ${activeSemester.startDate}</span>
              </div>
              <span style="font-size:0.7rem; padding:3px 10px; border-radius:20px; font-weight:600; color:var(--green); background:rgba(48,209,88,0.15);">Active</span>
            </div>
            <button onclick="window.adminModule.endSemester()" style="width:100%; margin-top:12px; background:rgba(255,69,58,0.15); color:var(--red); border:none; border-radius:10px; padding:10px; font-weight:700; font-size:0.85rem; cursor:pointer;">End Semester</button>
            <div style="font-size:0.7rem; color:var(--muted); text-align:center; margin-top:8px;">Students will see the “Semester Ended” screen</div>
          `;
        } else {
          // No active semester -> Show Start Form
          const today = new Date().toISOString().split('T')[0];
          area.innerHTML = `
            <h4 style="margin:0 0 4px; font-size:0.9rem;">Semester</h4>
            <div style="font-size:0.75rem; color:var(--muted); margin-bottom:10px;">No active semester. Start a new one to enable attendance tracking.</div>
            <div style="display:flex; gap:8px; align-items:center;">
              <input type="date" id="newSemesterStart" value="${today}" style="flex:1; min-width:0; padding:10px 12px; border-radius:10px; border:none; background:var(--card); color:white; color-scheme: dark;">
              <button onclick="window.adminModule.startSemester()" style="background:var(--accent); color:white; border:none; padding:10px 16px; border-radius:10px; font-weight:700; font-size:0.85rem; cursor:pointer;">Start</button>
            </div>
          `;
        }
        this._semHtml = area.innerHTML; // so a later re-render doesn't reset this card to "Loading..."
      } else {
        area.innerHTML = `<div style="color:var(--accent2);">Error loading semester status</div>`;
      }
    } catch (e) {
      area.innerHTML = `<div style="color:var(--accent2);">Error loading semester status</div>`;
    }
  }

  async startSemester() {
    const startDate = document.getElementById('newSemesterStart').value;
    if (!startDate) return alert('Start date is required');

    try {
      const res = await fetchWithAuth('/semester/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startDate })
      });

      if (res.ok) {
        alert('Semester started!');
        this.renderSemesterControl();
      } else {
        const data = await res.json();
        alert(data.message || 'Failed to start semester');
      }
    } catch (e) {
      alert('Error starting semester');
    }
  }

  async endSemester() {
    if (!confirm('Are you sure you want to END the current semester? This will lock it for students.')) return;

    try {
      const res = await fetchWithAuth('/semester/end', {
        method: 'POST'
      });

      if (res.ok) {
        alert('Semester ended successfully.');
        this.renderSemesterControl();
      } else {
        const data = await res.json();
        alert(data.message || 'Failed to end semester');
      }
    } catch (e) {
      alert('Error ending semester');
    }
  }

  async editStudent(id, field) {
      const user = this.users.find(u => u._id === id);
      const ov = document.createElement('div');
      ov.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.6); backdrop-filter:blur(5px); z-index:100; display:flex; align-items:center; justify-content:center; padding:1rem;';
      ov.innerHTML = `<div class="ios-card" style="width:100%; max-width:340px; padding:1.5rem; border-radius:28px; text-align:center;">
          <h2 style="font-size:1.2rem; font-weight:700; margin-bottom:0.25rem;">Change ${field}</h2>
          <p style="font-size:0.8rem; color:var(--muted); margin-bottom:1rem;">${user.username}</p>
          <input type="text" placeholder="New ${field}" style="width:100%; padding:12px; background:var(--surface); border:1px solid var(--border); border-radius:14px; color:white; margin-bottom:1.25rem; box-sizing:border-box;">
          <div style="display:flex; gap:0.75rem;">
            <button class="cancel" style="flex:1; padding:12px; background:var(--surface); border:1px solid var(--border); color:white; border-radius:999px; font-weight:600;">Cancel</button>
            <button class="save" style="flex:1; padding:12px; background:var(--accent); border:none; color:white; border-radius:999px; font-weight:600;">Save</button>
          </div></div>`;
      document.body.appendChild(ov);
      const input = ov.querySelector('input');
      if (field === 'username') input.value = user.username;
      input.focus();
      const value = await new Promise(r => { ov.querySelector('.save').onclick = () => r(input.value); ov.querySelector('.cancel').onclick = () => r(null); });
      ov.remove();
      if (!value) return;

      try {
          const res = await fetchWithAuth(`/auth/users/${id}`, {
              method: 'PUT',
              body: JSON.stringify({ [field]: value })
          });
          if (res.ok) {
              alert('Student updated.');
              await this.onShow();
          } else {
              const err = await res.json();
              alert(err.message || 'Failed to update student.');
          }
      } catch (e) {
          alert('Error updating student.');
      }
  }

  async deleteStudent(id) {
      if (!confirm('Are you sure you want to delete this student?')) return;

      try {
          const res = await fetchWithAuth(`/auth/users/${id}`, {
              method: 'DELETE'
          });
          if (res.ok) {
              alert('Student deleted.');
              await this.onShow();
          } else {
              alert('Failed to delete student.');
          }
      } catch (e) {
          alert('Error deleting student.');
      }
  }
}
