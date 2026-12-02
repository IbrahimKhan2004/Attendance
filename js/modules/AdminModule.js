import { fetchWithAuth } from '../core/api.js';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export class AdminModule {
  constructor() {
    this.container = document.getElementById('adminContainer');
    this.users = [];
    this.allAttendance = [];
    this.ttDay = 1; // which day is currently open in the Timetable editor
    this.openSections = new Set(['sec_semesterControl']); // which accordion sections stay expanded across re-renders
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

    let holidaysHtml = holidays.map((h, i) => `
      <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:0.5rem; padding: 0.5rem; border-bottom: 1px solid var(--border);">
          <div style="flex:1; min-width:0; display:flex; flex-wrap:wrap; gap:0.4rem;">
            <input type="text" id="holidayName_${i}" value="${h.name}" style="background:var(--bg); color:white; border:1px solid var(--border); border-radius:4px; padding:4px; flex:1; min-width:100px;">
            <input type="date" id="holidayDate_${i}" value="${h.date}" style="background:var(--bg); color:white; border:1px solid var(--border); border-radius:4px; padding:4px; color-scheme: dark; min-width:0;">
          </div>
          <div style="display:flex; gap:0.5rem;">
            ${i > 0 ? `<button onclick="window.adminModule.swapHoliday(${i}, -1)" style="background:var(--surface); color:white; border:1px solid var(--border); padding:4px 8px; border-radius:4px;">↑</button>` : ''}
            ${i < holidays.length - 1 ? `<button onclick="window.adminModule.swapHoliday(${i}, 1)" style="background:var(--surface); color:white; border:1px solid var(--border); padding:4px 8px; border-radius:4px;">↓</button>` : ''}
            <button onclick="window.adminModule.deleteHoliday(${i})" style="background:var(--accent2); color:white; border:none; padding:4px 8px; border-radius:4px;">Del</button>
          </div>
      </div>
    `).join('');

    this.container.innerHTML = `
      <h2 style="margin-top: 1rem;">Admin Dashboard</h2>

      <div style="margin-top: 1rem;">
        <h3 style="margin-bottom: 1rem;">Configuration</h3>

        <div id="semesterControlWrap" style="margin-bottom: 1rem; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); overflow:hidden;">
          <div onclick="window.adminModule.toggleSection('sec_semesterControl')" style="display:flex; align-items:center; justify-content:space-between; padding:1rem; cursor:pointer;">
            <h4 style="margin:0; line-height:1.4;">Semester Control</h4>
            <span id="sec_semesterControl_chevron" style="transition:transform 0.2s; display:inline-block; font-size:1.1rem; color:var(--muted); transform:${this.sectionState('sec_semesterControl').rotate};">▾</span>
          </div>
          <div id="sec_semesterControl" style="padding:0 1rem 1rem; display:${this.sectionState('sec_semesterControl').display};">
            <div id="semesterStatusArea" style="margin-top: 0.5rem;">Loading semester status...</div>
          </div>
        </div>

        <div style="margin-bottom: 1rem; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); overflow:hidden;">
          <div onclick="window.adminModule.toggleSection('sec_collegeInfo')" style="display:flex; align-items:center; justify-content:space-between; padding:1rem; cursor:pointer;">
            <h4 style="margin:0; line-height:1.4;">College & Section Info</h4>
            <span id="sec_collegeInfo_chevron" style="transition:transform 0.2s; display:inline-block; font-size:1.1rem; color:var(--muted); transform:${this.sectionState('sec_collegeInfo').rotate};">▾</span>
          </div>
          <div id="sec_collegeInfo" style="padding:0 1rem 1rem; display:${this.sectionState('sec_collegeInfo').display};">
            <div style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-bottom: 0.5rem;">
              <input type="text" id="confCollege" value="${gc.collegeName || ''}" placeholder="College Name" style="flex:1; padding: 8px; border-radius: 4px; border: 1px solid var(--border); background: var(--bg); color: white;">
              <input type="text" id="confLocation" value="${gc.location || ''}" placeholder="Location" style="flex:1; padding: 8px; border-radius: 4px; border: 1px solid var(--border); background: var(--bg); color: white;">
            </div>
            <div style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-bottom: 0.5rem;">
              <input type="text" id="confSection" value="${gc.sectionName || ''}" placeholder="Section" style="flex:1; padding: 8px; border-radius: 4px; border: 1px solid var(--border); background: var(--bg); color: white;">
              <input type="text" id="confYear" value="${gc.year || ''}" placeholder="Year" style="flex:1; padding: 8px; border-radius: 4px; border: 1px solid var(--border); background: var(--bg); color: white;">
            </div>
          </div>
        </div>

        <div style="margin-bottom: 1rem; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); overflow:hidden;">
          <div onclick="window.adminModule.toggleSection('sec_offDays')" style="display:flex; align-items:center; justify-content:space-between; padding:1rem; cursor:pointer;">
            <h4 style="margin:0; line-height:1.4;">Off Days (Check to set as OFF)</h4>
            <span id="sec_offDays_chevron" style="transition:transform 0.2s; display:inline-block; font-size:1.1rem; color:var(--muted); transform:${this.sectionState('sec_offDays').rotate};">▾</span>
          </div>
          <div id="sec_offDays" style="padding:0 1rem 1rem; display:${this.sectionState('sec_offDays').display};">
            <div style="display:flex; gap:1rem; flex-wrap:wrap; margin-top: 0.5rem;">
              ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => `
                <label style="display:flex; align-items:center; gap:0.25rem;">
                  <input type="checkbox" id="offDay_${i}" value="${i}" ${offDays.includes(i) ? 'checked' : ''} onchange="window.adminModule.toggleOffDay(${i}, this.checked)">
                  ${d}
                </label>
              `).join('')}
            </div>
          </div>
        </div>

        <div style="margin-bottom: 1rem; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); overflow:hidden;">
          <div onclick="window.adminModule.toggleSection('sec_holidays')" style="display:flex; align-items:center; justify-content:space-between; padding:1rem; cursor:pointer;">
            <h4 style="margin:0; line-height:1.4;">Holidays</h4>
            <span id="sec_holidays_chevron" style="transition:transform 0.2s; display:inline-block; font-size:1.1rem; color:var(--muted); transform:${this.sectionState('sec_holidays').rotate};">▾</span>
          </div>
          <div id="sec_holidays" style="padding:0 1rem 1rem; display:${this.sectionState('sec_holidays').display};">
            <div style="display:flex; gap:0.5rem; margin-bottom: 0.5rem;">
              <button onclick="window.adminModule.addHoliday()" style="background:var(--surface); border:1px solid var(--border); color:white; padding:4px 8px; border-radius:4px;">+ Add Holiday</button>
              <button onclick="window.adminModule.openHolidayImportModal()" style="background:var(--bg); border:1px solid var(--accent); color:var(--accent); padding:4px 8px; border-radius:4px; font-weight:600;">⇪ Import from JSON</button>
            </div>
            <div id="holidaysList" style="margin-top:0.5rem;">
              ${holidaysHtml}
            </div>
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

        <div style="margin-bottom: 1rem; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); overflow:hidden;">
          <div onclick="window.adminModule.toggleSection('sec_subjects')" style="display:flex; align-items:center; justify-content:space-between; padding:1rem; cursor:pointer;">
            <h4 style="margin:0; line-height:1.4;">Subjects</h4>
            <span id="sec_subjects_chevron" style="transition:transform 0.2s; display:inline-block; font-size:1.1rem; color:var(--muted); transform:${this.sectionState('sec_subjects').rotate};">▾</span>
          </div>
          <div id="sec_subjects" style="padding:0 1rem 1rem; display:${this.sectionState('sec_subjects').display};">
            <div id="subjectsChips" style="display:flex; gap:0.5rem; flex-wrap:wrap; margin: 0.5rem 0;">
              ${subjects.map((s, i) => `
                <span style="display:flex; align-items:center; gap:6px; background:var(--bg); border:1px solid var(--border); padding:4px 8px; border-radius:16px; font-size:0.85rem;">
                  ${s}
                  <button onclick="window.adminModule.deleteSubject(${i})" style="background:none; border:none; color:var(--accent2); cursor:pointer; font-weight:700; padding:0;">✕</button>
                </span>
              `).join('')}
            </div>
            <div style="display:flex; gap:0.5rem;">
              <input type="text" id="newSubjectInput" placeholder="e.g. DBMS" style="flex:1; padding:8px; border-radius:4px; border:1px solid var(--border); background:var(--bg); color:white;">
              <button onclick="window.adminModule.addSubject()" style="background:var(--accent); color:white; border:none; padding:8px 12px; border-radius:8px; font-weight:600;">+ Add</button>
            </div>
          </div>
        </div>

        <div style="margin-bottom: 1rem; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); overflow:hidden;">
          <div onclick="window.adminModule.toggleSection('sec_periods')" style="display:flex; align-items:center; justify-content:space-between; padding:1rem; cursor:pointer;">
            <h4 style="margin:0; line-height:1.4;">Periods (time slots, same every day)</h4>
            <span id="sec_periods_chevron" style="transition:transform 0.2s; display:inline-block; font-size:1.1rem; color:var(--muted); transform:${this.sectionState('sec_periods').rotate};">▾</span>
          </div>
          <div id="sec_periods" style="padding:0 1rem 1rem; display:${this.sectionState('sec_periods').display};">
            <div id="periodsList" style="margin-top:0.5rem;">
              ${periods.map((p, i) => `
                <div style="display:flex; gap:0.5rem; align-items:center; flex-wrap:wrap; margin-bottom:0.5rem;">
                  <input type="text" id="pdLabel_${i}" value="${p.label ?? (i+1)}" placeholder="#" style="width:40px; padding:6px; border-radius:4px; border:1px solid var(--border); background:var(--bg); color:white; text-align:center;">
                  <input type="time" id="pdStart_${i}" value="${p.start || ''}" style="flex:1; min-width:100px; padding:6px; border-radius:4px; border:1px solid var(--border); background:var(--bg); color:white; color-scheme: dark;">
                  <span style="color:var(--muted);">to</span>
                  <input type="time" id="pdEnd_${i}" value="${p.end || ''}" style="flex:1; min-width:100px; padding:6px; border-radius:4px; border:1px solid var(--border); background:var(--bg); color:white; color-scheme: dark;">
                  <button onclick="window.adminModule.deletePeriod(${i})" style="background:var(--accent2); color:white; border:none; padding:6px 10px; border-radius:4px;">Del</button>
                </div>
              `).join('')}
            </div>
            <button onclick="window.adminModule.addPeriod()" style="background:var(--surface); border:1px solid var(--border); color:white; padding:6px 10px; border-radius:4px;">+ Add Period</button>
          </div>
        </div>

        <div style="margin-bottom: 1rem; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); overflow:hidden;">
          <div onclick="window.adminModule.toggleSection('sec_timetable')" style="display:flex; align-items:center; justify-content:space-between; padding:1rem; cursor:pointer;">
            <h4 style="margin:0; line-height:1.4;">Timetable</h4>
            <span id="sec_timetable_chevron" style="transition:transform 0.2s; display:inline-block; font-size:1.1rem; color:var(--muted); transform:${this.sectionState('sec_timetable').rotate};">▾</span>
          </div>
          <div id="sec_timetable" style="padding:0 1rem 1rem; display:${this.sectionState('sec_timetable').display};">
            <p style="font-size:0.8rem; color:var(--muted); margin-bottom:0.5rem;">Pick a subject for each period, per day. Add periods above first — or import everything at once below.</p>
            <div style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-bottom:0.75rem;">
              ${DAY_NAMES.map((d, i) => offDays.includes(i) ? '' : `
                <button onclick="window.adminModule.selectTTDay(${i})" style="background:${i === this.ttDay ? 'var(--accent)' : 'var(--bg)'}; color:white; border:1px solid var(--border); padding:6px 10px; border-radius:6px; font-size:0.8rem;">${d}</button>
              `).join('')}
            </div>
            <div id="ttDayEditor">
              ${offDays.includes(this.ttDay) ? `<p style="color:var(--muted); font-size:0.85rem;">This day is OFF.</p>` : this.renderTTDayEditor(gc)}
            </div>
            <button onclick="window.adminModule.openImportModal()" style="margin-top:0.75rem; background:var(--bg); border:1px solid var(--accent); color:var(--accent); padding:6px 12px; border-radius:6px; font-weight:600; font-size:0.85rem;">⇪ Import Timetable from JSON</button>
          </div>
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

        <div style="margin-bottom: 1rem; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); overflow:hidden;">
          <div onclick="window.adminModule.toggleSection('sec_syllabus')" style="display:flex; align-items:center; justify-content:space-between; padding:1rem; cursor:pointer;">
            <h4 style="margin:0; line-height:1.4;">Syllabus</h4>
            <span id="sec_syllabus_chevron" style="transition:transform 0.2s; display:inline-block; font-size:1.1rem; color:var(--muted); transform:${this.sectionState('sec_syllabus').rotate};">▾</span>
          </div>
          <div id="sec_syllabus" style="padding:0 1rem 1rem; display:${this.sectionState('sec_syllabus').display};">
            <p style="font-size:0.8rem; color:var(--muted); margin-bottom:0.5rem;">Units per subject.</p>
            <div id="syllabusEditor">
              ${syllabus.map((s, si) => `
                <div style="border:1px solid var(--border); border-radius:8px; padding:0.75rem; margin-bottom:0.75rem; background:var(--bg);">
                  <div style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-bottom:0.5rem;">
                    <input type="text" id="sylSubject_${si}" value="${s.subject || ''}" placeholder="Subject" style="flex:1; min-width:0; padding:6px; border-radius:4px; border:1px solid var(--border); background:var(--surface); color:white;">
                    <button onclick="window.adminModule.deleteSyllabusSubject(${si})" style="background:var(--accent2); color:white; border:none; padding:6px 10px; border-radius:4px;">Del</button>
                  </div>
                  <div id="sylUnits_${si}">
                    ${(s.units || []).map((u, ui) => `
                      <div style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-bottom:0.4rem;">
                        <input type="text" id="sylUnitTitle_${si}_${ui}" value="${u.title || ''}" placeholder="Unit title" style="flex:1; min-width:120px; padding:6px; border-radius:4px; border:1px solid var(--border); background:var(--surface); color:white;">
                        <input type="text" id="sylUnitDesc_${si}_${ui}" value="${u.desc || ''}" placeholder="Description" style="flex:2; min-width:150px; padding:6px; border-radius:4px; border:1px solid var(--border); background:var(--surface); color:white;">
                        <button onclick="window.adminModule.deleteSyllabusUnit(${si},${ui})" style="background:var(--accent2); color:white; border:none; padding:6px 10px; border-radius:4px;">✕</button>
                      </div>
                    `).join('')}
                  </div>
                  <button onclick="window.adminModule.addSyllabusUnit(${si})" style="background:var(--surface); border:1px solid var(--border); color:white; padding:4px 8px; border-radius:4px; font-size:0.8rem;">+ Add Unit</button>
                </div>
              `).join('')}
            </div>
            <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
              <button onclick="window.adminModule.addSyllabusSubject()" style="background:var(--surface); border:1px solid var(--border); color:white; padding:6px 10px; border-radius:4px;">+ Add Subject to Syllabus</button>
              <button onclick="window.adminModule.openSyllabusImportModal()" style="background:var(--bg); border:1px solid var(--accent); color:var(--accent); padding:6px 10px; border-radius:4px; font-weight:600;">⇪ Import from JSON</button>
            </div>
          </div>
        </div>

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

        <button onclick="window.adminModule.saveConfig()" style="background:var(--accent); color:white; border:none; padding:8px 16px; border-radius:8px; font-weight:600; width:100%;">Save Global Config</button>
      </div>

      <div style="margin-top: 2rem;">
        <h3 style="margin-bottom: 1rem;">Manage Students</h3>
        <div style="margin-bottom: 1rem; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); overflow:hidden;">
          <div onclick="window.adminModule.toggleSection('sec_addStudent')" style="display:flex; align-items:center; justify-content:space-between; padding:1rem; cursor:pointer;">
            <h4 style="margin:0; line-height:1.4;">Add Student</h4>
            <span id="sec_addStudent_chevron" style="transition:transform 0.2s; display:inline-block; font-size:1.1rem; color:var(--muted); transform:${this.sectionState('sec_addStudent').rotate};">▾</span>
          </div>
          <div id="sec_addStudent" style="padding:0 1rem 1rem; display:${this.sectionState('sec_addStudent').display};">
            <input type="text" id="newStudentUsername" placeholder="Username" style="width: 100%; padding: 8px; margin-bottom: 0.5rem; border-radius: 4px; border: 1px solid var(--border); background: var(--bg); color: white; box-sizing:border-box;">
            <input type="text" id="newStudentPassword" placeholder="Password" style="width: 100%; padding: 8px; margin-bottom: 0.5rem; border-radius: 4px; border: 1px solid var(--border); background: var(--bg); color: white; box-sizing:border-box;">
            <button onclick="window.adminModule.addStudent()" style="background:var(--accent); color:white; border:none; padding:6px 12px; border-radius:8px; font-weight:600;">Add Student</button>
          </div>
        </div>
        <div id="studentsList">
            ${this.users.map(u => `
                <div style="display:flex; justify-content:space-between; padding: 0.5rem; border-bottom: 1px solid var(--border);">
                    <span>${u.username}</span>
                    <span><button onclick="window.adminModule.editStudent('${u._id}', 'username')" style="background:var(--accent); color:white; border:none; padding:4px 8px; border-radius:4px;">Username</button> <button onclick="window.adminModule.editStudent('${u._id}', 'password')" style="background:var(--accent); color:white; border:none; padding:4px 8px; border-radius:4px;">Password</button> <button onclick="window.adminModule.deleteStudent('${u._id}')" style="background:var(--accent2); color:white; border:none; padding:4px 8px; border-radius:4px;">Delete</button></span>
                </div>
            `).join('')}
        </div>
      </div>

      <div style="margin-top: 2rem; margin-bottom: 3rem;">
        <h3 style="margin-bottom: 1rem;">Students Attendance Overview</h3>
        <div id="adminAttendanceOverview">
          ${this.allAttendance.map(ua => {
            const totalClasses = ua.attendance.reduce((sum, d) => sum + d.records.length, 0);
            const presentClasses = ua.attendance.reduce((sum, d) => sum + d.records.filter(r => r.status === 'present').length, 0);
            const pct = totalClasses === 0 ? 0 : Math.round((presentClasses/totalClasses)*100);
            return `
              <div style="margin-bottom: 0.5rem; padding: 0.5rem; background: var(--surface); border-radius: 8px;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <strong>${ua.user.username}</strong>
                  <span style="color: ${pct < 75 ? 'var(--accent2)' : 'var(--accent)'}; font-weight: bold;">${pct}%</span>
                </div>
                <div style="font-size: 0.8rem; color: var(--muted);">Total Classes: ${totalClasses} | Present: ${presentClasses}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    window.adminModule = this;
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

    return periods.map((p, i) => {
      const current = dayEntries[i] || { sub: '', teacher: '' };
      const label = p.label || (i + 1);
      const timeStr = (p.start && p.end) ? `${p.start}–${p.end}` : '';
      return `
        <div style="display:flex; gap:0.5rem; align-items:center; margin-bottom:0.5rem;">
          <span style="width:70px; font-size:0.75rem; color:var(--muted);">P${label}<br>${timeStr}</span>
          <select id="ttSub_${i}" onchange="window.adminModule.setTTCell(${i}, 'sub', this.value)" style="flex:1; padding:6px; border-radius:4px; border:1px solid var(--border); background:var(--bg); color:white;">
            <option value="">-- OFF / Free --</option>
            <option value="LUNCH" ${current.sub === 'LUNCH' ? 'selected' : ''}>LUNCH</option>
            ${subjects.map(s => `<option value="${s}" ${current.sub === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
          <input type="text" id="ttTeacher_${i}" value="${current.teacher || ''}" placeholder="Teacher (optional)" oninput="window.adminModule.setTTCell(${i}, 'teacher', this.value)" style="flex:1; padding:6px; border-radius:4px; border:1px solid var(--border); background:var(--bg); color:white;">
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
            <div style="display:flex; justify-content:space-between; align-items:center; background:var(--bg); padding:1rem; border-radius:8px; border:1px solid var(--border);">
              <div>
                <div style="font-weight:600; font-size:1.1rem;">${activeSemester.sectionName}</div>
                <div style="font-size:0.8rem; color:var(--muted); margin-top:4px;">Started: ${activeSemester.startDate}</div>
              </div>
              <button onclick="window.adminModule.endSemester()" style="background:var(--accent2); color:white; border:none; padding:8px 16px; border-radius:8px; font-weight:600;">End Semester</button>
            </div>
          `;
        } else {
          // No active semester -> Show Start Form
          const today = new Date().toISOString().split('T')[0];
          area.innerHTML = `
            <div style="background:var(--bg); padding:1rem; border-radius:8px; border:1px solid var(--border);">
              <div style="font-size:0.9rem; color:var(--muted); margin-bottom:0.5rem;">No active semester. Start a new one to enable attendance tracking.</div>
              <div style="display:flex; gap:0.5rem; align-items:center;">
                <input type="date" id="newSemesterStart" value="${today}" style="flex:1; padding:8px; border-radius:4px; border:1px solid var(--border); background:var(--surface); color:white; color-scheme: dark;">
                <button onclick="window.adminModule.startSemester()" style="background:var(--accent); color:white; border:none; padding:8px 16px; border-radius:8px; font-weight:600;">Start Semester</button>
              </div>
            </div>
          `;
        }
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
