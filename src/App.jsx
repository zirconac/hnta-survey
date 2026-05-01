import { useState, useRef, useEffect, useCallback } from "react";

// ─── Storage helper (guards against window.storage being unavailable) ─────────
const store = {
  get: async (key) => { try { return await window.storage.get(key); } catch { return null; } },
  set: async (key, val) => { try { await window.storage.set(key, JSON.stringify(val)); return true; } catch { return false; } },
  del: async (key) => { try { await window.storage.delete(key); } catch {} },
  list: async (prefix) => { try { const r = await window.storage.list(prefix); return r?.keys || []; } catch { return []; } },
  getJSON: async (key) => { try { const r = await window.storage.get(key); return r ? JSON.parse(r.value) : null; } catch { return null; } },
};

// ─── Data ────────────────────────────────────────────────────────────────────
const BUILDING_TYPES = [
  { id: "residential_house",  label: "Residential House",            icon: "🏠" },
  { id: "residential_flat",   label: "Residential Flat / Apartment", icon: "🏢" },
  { id: "hmo",                label: "HMO / Shared Housing",         icon: "🏘️" },
  { id: "sheltered",          label: "Sheltered / Supported Housing", icon: "🏡" },
  { id: "commercial_office",  label: "Commercial Office",            icon: "🏬" },
  { id: "retail",             label: "Retail Unit",                  icon: "🏪" },
  { id: "industrial",         label: "Industrial / Warehouse",       icon: "🏭" },
  { id: "community",          label: "Community / Public Building",  icon: "🏛️" },
  { id: "mixed_use",          label: "Mixed Use",                    icon: "🏗️" },
  { id: "vacant",             label: "Vacant / Derelict",            icon: "🚧" },
];

const OPTS = {
  condition:  { opts: ["N/A","Good","Fair","Poor","Critical"],                          colors: {"N/A":"#64748b",Good:"#22c55e",Fair:"#f59e0b",Poor:"#f97316",Critical:"#ef4444"} },
  compliance: { opts: ["N/A","Compliant","Minor Issue","Major Issue","Non-Compliant"], colors: {"N/A":"#64748b",Compliant:"#22c55e","Minor Issue":"#f59e0b","Major Issue":"#f97316","Non-Compliant":"#ef4444"} },
  yesno:      { opts: ["N/A","Yes","No","Partial"],                                    colors: {"N/A":"#64748b",Yes:"#22c55e",No:"#ef4444",Partial:"#f59e0b"} },
};

const SECTIONS = [
  { id:"property", title:"Property Details", icon:"📋", fields:[
    {id:"address",          label:"Property Address",               type:"textarea"},
    {id:"uprn",             label:"UPRN / Reference No.",           type:"text"},
    {id:"surveyor",         label:"Surveyor Name",                  type:"text"},
    {id:"survey_date",      label:"Survey Date",                    type:"date"},
    {id:"survey_time",      label:"Survey Time",                    type:"time"},
    {id:"access_notes",     label:"Access Notes",                   type:"textarea"},
    {id:"occupancy_status", label:"Occupancy Status",               type:"select", options:["Occupied","Vacant","Partially Occupied","Unknown"]},
    {id:"construction_year",label:"Approx. Year of Construction",   type:"text"},
    {id:"floors",           label:"Number of Floors / Storeys",     type:"number"},
    {id:"units",            label:"No. of Units / Dwellings",       type:"number"},
  ]},
  { id:"external", title:"External Condition", icon:"🏗️", items:[
    {id:"roof_covering",   label:"Roof Covering",                      type:"condition"},
    {id:"roof_structure",  label:"Roof Structure / Gutters & Fascias", type:"condition"},
    {id:"chimneys",        label:"Chimneys / Flues",                   type:"condition"},
    {id:"external_walls",  label:"External Walls / Cladding",          type:"condition"},
    {id:"render_pointing", label:"Render / Pointing / Brickwork",      type:"condition"},
    {id:"windows_ext",     label:"Windows (External)",                 type:"condition"},
    {id:"doors_ext",       label:"Doors & Frames (External)",          type:"condition"},
    {id:"damp_evidence",   label:"Evidence of Damp / Staining",        type:"condition"},
    {id:"drains_gutters",  label:"Drains & Rainwater Goods",           type:"condition"},
    {id:"boundary_walls",  label:"Boundary Walls / Fencing / Gates",   type:"condition"},
    {id:"paths_drives",    label:"Paths, Driveways & Hardstanding",    type:"condition"},
    {id:"grounds",         label:"Grounds / Landscaping",              type:"condition"},
    {id:"signage",         label:"Signage & Wayfinding",               type:"condition"},
  ]},
  { id:"internal", title:"Internal Structure", icon:"🔨", items:[
    {id:"internal_walls",     label:"Internal Walls & Partitions",        type:"condition"},
    {id:"ceilings",           label:"Ceilings",                           type:"condition"},
    {id:"floors_int",         label:"Floor Surfaces",                     type:"condition"},
    {id:"floor_structure",    label:"Floor Structure / Joists",           type:"condition"},
    {id:"stairs",             label:"Staircases & Handrails",             type:"condition"},
    {id:"internal_doors",     label:"Internal Doors & Frames",            type:"condition"},
    {id:"windows_int",        label:"Windows (Internal)",                 type:"condition"},
    {id:"roof_space",         label:"Roof Space / Loft",                  type:"condition"},
    {id:"cellar",             label:"Cellar / Basement (if applicable)",  type:"condition"},
    {id:"structural_movement",label:"Structural Movement / Cracking",     type:"condition"},
    {id:"dampness",           label:"Dampness / Mould / Condensation",    type:"condition"},
    {id:"asbestos_risk",      label:"Suspected Asbestos Risk",            type:"condition"},
  ]},
  { id:"services", title:"Services & Utilities", icon:"⚡", items:[
    {id:"electrical_supply",  label:"Electrical Supply / Consumer Unit",  type:"condition"},
    {id:"electrical_wiring",  label:"Visible Wiring Condition",           type:"condition"},
    {id:"gas_supply",         label:"Gas Supply & Meter",                 type:"condition"},
    {id:"gas_pipework",       label:"Gas Pipework (visible)",             type:"condition"},
    {id:"heating_system",     label:"Heating System (boiler/HVAC)",       type:"condition"},
    {id:"radiators",          label:"Radiators / Heat Emitters",          type:"condition"},
    {id:"hot_water",          label:"Hot Water System",                   type:"condition"},
    {id:"cold_water",         label:"Cold Water Supply & Storage",        type:"condition"},
    {id:"plumbing",           label:"Plumbing & Pipework",                type:"condition"},
    {id:"sanitary_fittings",  label:"Sanitary Fittings (bathrooms/WC)",   type:"condition"},
    {id:"drainage",           label:"Surface & Foul Drainage",            type:"condition"},
    {id:"ventilation",        label:"Ventilation (MVH/natural)",          type:"condition"},
    {id:"telecoms",           label:"Telecoms / IT Infrastructure",       type:"condition"},
    {id:"lifts",              label:"Lifts / Escalators (if applicable)", type:"condition"},
  ]},
  { id:"fire", title:"Fire Safety", icon:"🔥", items:[
    {id:"fire_alarms",     label:"Fire Alarm System",                   type:"compliance"},
    {id:"smoke_detectors", label:"Smoke & Heat Detectors",              type:"compliance"},
    {id:"co_detectors",    label:"Carbon Monoxide Detectors",           type:"compliance"},
    {id:"emerg_lighting",  label:"Emergency Lighting",                  type:"compliance"},
    {id:"fire_doors",      label:"Fire Doors & Self-Closing",           type:"compliance"},
    {id:"fire_escape",     label:"Fire Escape Routes",                  type:"compliance"},
    {id:"fire_signage",    label:"Fire Safety Signage",                 type:"compliance"},
    {id:"extinguishers",   label:"Fire Extinguishers",                  type:"compliance"},
    {id:"sprinklers",      label:"Sprinkler System (if applicable)",    type:"compliance"},
    {id:"compartmentation",label:"Fire Compartmentation / Stopping",    type:"compliance"},
    {id:"ews_cert",        label:"EWS1 Certificate (if applicable)",    type:"yesno"},
    {id:"fra_current",     label:"Fire Risk Assessment Current",        type:"yesno"},
  ]},
  { id:"health", title:"Health & Safety", icon:"⚠️", items:[
    {id:"asbestos_register",label:"Asbestos Register / Survey Available",  type:"yesno"},
    {id:"legionella",       label:"Legionella Risk Assessment Current",     type:"yesno"},
    {id:"gas_cert",         label:"Gas Safety Certificate Current",         type:"yesno"},
    {id:"eicr",             label:"EICR Current (Electrical)",              type:"yesno"},
    {id:"pat_testing",      label:"PAT Testing Current",                    type:"yesno"},
    {id:"hazardous_mats",   label:"Hazardous Materials Present",            type:"yesno"},
    {id:"lead_paint",       label:"Lead Paint Risk",                        type:"compliance"},
    {id:"radon",            label:"Radon Risk",                             type:"compliance"},
    {id:"trip_hazards",     label:"Trip / Fall Hazards",                    type:"compliance"},
    {id:"security",         label:"General Security",                       type:"compliance"},
    {id:"ppe_required",     label:"PPE Requirements on Site",               type:"yesno"},
  ]},
  { id:"access", title:"Accessibility", icon:"♿", items:[
    {id:"level_access",    label:"Level / Step-Free Access",              type:"compliance"},
    {id:"entrance_width",  label:"Entrance Door Width (≥775mm)",          type:"compliance"},
    {id:"wheelchair",      label:"Wheelchair Access Throughout",           type:"compliance"},
    {id:"accessible_wc",   label:"Accessible WC Facilities",              type:"compliance"},
    {id:"handrails_ramps", label:"Handrails & Ramps",                     type:"compliance"},
    {id:"lift_access",     label:"Lift Access (multi-storey)",            type:"compliance"},
    {id:"tactile",         label:"Signage / Tactile Indicators",          type:"compliance"},
    {id:"hearing_loop",    label:"Hearing Loop / Induction",              type:"compliance"},
    {id:"disabled_parking",label:"Disabled Parking Provision",            type:"compliance"},
    {id:"dda",             label:"Overall DDA / Equality Act Compliance", type:"compliance"},
  ]},
  { id:"energy", title:"Energy & Environment", icon:"🌱", items:[
    {id:"epc",             label:"EPC Rating Available",                  type:"yesno"},
    {id:"wall_insulation", label:"Wall Insulation",                       type:"condition"},
    {id:"roof_insulation", label:"Roof / Loft Insulation",               type:"condition"},
    {id:"floor_insulation",label:"Floor Insulation",                      type:"condition"},
    {id:"glazing",         label:"Glazing (double/triple)",               type:"condition"},
    {id:"solar",           label:"Solar PV / Thermal Panels",            type:"condition"},
    {id:"heat_pump",       label:"Heat Pump / Renewable Heating",        type:"condition"},
    {id:"ev_charging",     label:"EV Charging Provision",                type:"condition"},
    {id:"water_efficiency",label:"Water Efficiency Measures",            type:"compliance"},
    {id:"waste",           label:"Waste / Recycling Provision",          type:"compliance"},
    {id:"tpo",             label:"TPO / Trees on Site",                  type:"yesno"},
    {id:"flood_risk",      label:"Flood Risk (known)",                   type:"compliance"},
  ]},
  { id:"communal", title:"Communal Areas", icon:"🚪", items:[
    {id:"entrance",         label:"Communal Entrance / Lobby",   type:"condition"},
    {id:"corridors",        label:"Corridors & Hallways",        type:"condition"},
    {id:"comm_stairs",      label:"Communal Staircases",         type:"condition"},
    {id:"bin_stores",       label:"Bin Stores / Waste Areas",   type:"condition"},
    {id:"bike_storage",     label:"Cycle Storage",               type:"condition"},
    {id:"plant_rooms",      label:"Plant Rooms / Meter Rooms",  type:"condition"},
    {id:"car_park",         label:"Car Park / Parking Areas",   type:"condition"},
    {id:"comm_lighting",    label:"Communal Lighting",           type:"condition"},
    {id:"intercom",         label:"Intercom / Access Control",  type:"condition"},
    {id:"cctv",             label:"CCTV Coverage",               type:"condition"},
  ]},
  { id:"summary", title:"Summary & Recommendations", icon:"📝", fields:[
    {id:"overall_condition",   label:"Overall Condition Rating",   type:"select", options:["Good","Satisfactory","Poor","Critical - Immediate Action"]},
    {id:"urgent_works",        label:"Urgent / Immediate Works Required",    type:"textarea"},
    {id:"short_term",          label:"Short Term Works (0–12 months)",       type:"textarea"},
    {id:"medium_term",         label:"Medium Term Works (1–5 years)",        type:"textarea"},
    {id:"long_term",           label:"Long Term Works (5+ years)",           type:"textarea"},
    {id:"further_invest",      label:"Further Investigations Required",      type:"textarea"},
    {id:"estimated_cost",      label:"Estimated Cost Band", type:"select", options:["<£5,000","£5,000–£25,000","£25,000–£100,000","£100,000–£500,000",">£500,000","TBC"]},
    {id:"priority",            label:"Priority Level", type:"select", options:["P1 - Immediate","P2 - Urgent (3 months)","P3 - Standard (12 months)","P4 - Planned (1-5 years)","P5 - Aspirational"]},
    {id:"general_notes",       label:"General Notes & Observations",         type:"textarea"},
  ]},
];

// ─── M365 save ────────────────────────────────────────────────────────────────
async function saveToM365(reportText, settings, address, dateStr) {
  const safeName = (address || "Survey").replace(/[^a-zA-Z0-9 ]/g, "_").trim().slice(0, 40);
  const safeDate = (dateStr || new Date().toLocaleDateString("en-GB")).replace(/\//g, "-");
  const filename = `HNTAS_${safeName}_${safeDate}.txt`;
  const tasks = [];

  if (settings.onedriveFolder) {
    tasks.push(`Save a file named "${filename}" in OneDrive folder "${settings.onedriveFolder}" (create folder if needed). File content:\n${reportText}`);
  }
  if (settings.emailTo) {
    tasks.push(`Send an Outlook email to ${settings.emailTo} with subject "HNTAS Survey — ${safeName} — ${safeDate}" and the report text as the body.`);
  }
  if (!tasks.length) return { success: false, error: "No M365 destinations configured." };

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 1000,
        system: "Complete all Microsoft 365 tasks requested. Reply ONLY with JSON: {\"success\":true,\"done\":[\"...\",\"...\"]} or {\"success\":false,\"error\":\"...\"}",
        messages: [{ role: "user", content: tasks.join("\n\n") }],
        mcp_servers: [{ type: "url", url: "https://microsoft365.mcp.claude.com/mcp", name: "microsoft365" }],
      }),
    });
    const data = await res.json();
    const text = (data.content || []).filter(c => c.type === "text").map(c => c.text).join("");
    const m = text.match(/\{[\s\S]*?\}/);
    if (m) return JSON.parse(m[0]);
    if (data.content?.length) return { success: true, done: ["Sent to Microsoft 365"] };
    return { success: false, error: data.error?.message || "No response" };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

// ─── Image compression ────────────────────────────────────────────────────────
function compressImage(dataUrl, maxW = 1024, quality = 0.75) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      let w = img.width, h = img.height;
      if (w > maxW) { h = Math.round(h * maxW / w); w = maxW; }
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      c.getContext("2d").drawImage(img, 0, 0, w, h);
      resolve(c.toDataURL("image/jpeg", quality));
    };
    img.src = dataUrl;
  });
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const MONO = "'IBM Plex Mono', monospace";
const SANS = "'IBM Plex Sans', sans-serif";
const C = { bg: "#0a0f1e", panel: "#0f172a", border: "#1e293b", border2: "#334155", text: "#e2e8f0", muted: "#94a3b8", dim: "#475569", amber: "#f59e0b", green: "#22c55e", red: "#ef4444", blue: "#3b82f6" };

const inputStyle = {
  width: "100%", background: C.panel, border: `1px solid ${C.border2}`,
  borderRadius: "8px", color: C.text, fontFamily: SANS, fontSize: "14px",
  padding: "12px", boxSizing: "border-box", marginTop: "6px",
};

// ─── Confirm modal (replaces window.confirm) ──────────────────────────────────
function ConfirmModal({ message, onYes, onNo }) {
  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.75)", zIndex:400, display:"flex", alignItems:"center", justifyContent:"center", padding:"20px" }}>
      <div style={{ background:C.panel, border:`1px solid ${C.border2}`, borderRadius:"14px", padding:"28px", maxWidth:"380px", width:"100%" }}>
        <p style={{ color:C.text, fontFamily:SANS, fontSize:"15px", margin:"0 0 24px", lineHeight:1.5 }}>{message}</p>
        <div style={{ display:"flex", gap:"12px" }}>
          <button onClick={onYes} style={{ flex:1, padding:"13px", background:C.amber, color:C.bg, border:"none", borderRadius:"8px", fontFamily:MONO, fontSize:"13px", fontWeight:"700", cursor:"pointer" }}>Yes, proceed</button>
          <button onClick={onNo}  style={{ flex:1, padding:"13px", background:C.border, color:C.muted, border:`1px solid ${C.border2}`, borderRadius:"8px", fontFamily:MONO, fontSize:"13px", cursor:"pointer" }}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

// ─── Photo components ─────────────────────────────────────────────────────────
function PhotoStrip({ photos, onDelete, onView }) {
  if (!photos?.length) return null;
  return (
    <div style={{ display:"flex", gap:"8px", flexWrap:"wrap", marginTop:"10px" }}>
      {photos.map((p, i) => (
        <div key={i} style={{ position:"relative", width:"72px", height:"72px" }}>
          <img src={p.dataUrl} alt="" onClick={() => onView(p, i)}
            style={{ width:"72px", height:"72px", objectFit:"cover", borderRadius:"8px", border:`2px solid ${C.border2}`, cursor:"pointer", display:"block" }} />
          <button onClick={() => onDelete(i)}
            style={{ position:"absolute", top:"-6px", right:"-6px", width:"20px", height:"20px", borderRadius:"50%", background:C.red, border:"none", color:"#fff", fontSize:"12px", cursor:"pointer", fontWeight:"700", lineHeight:1, padding:0 }}>✕</button>
          {p.caption && (
            <div style={{ position:"absolute", bottom:0, left:0, right:0, background:"rgba(0,0,0,0.75)", borderRadius:"0 0 6px 6px", padding:"2px 4px", fontSize:"9px", color:C.text, overflow:"hidden", whiteSpace:"nowrap", textOverflow:"ellipsis" }}>{p.caption}</div>
          )}
        </div>
      ))}
    </div>
  );
}

function PhotoBtn({ count, onCapture }) {
  const ref = useRef();
  function handleChange(e) {
    Array.from(e.target.files).forEach(file => {
      const r = new FileReader();
      r.onload = async ev => {
        const compressed = await compressImage(ev.target.result);
        onCapture({ dataUrl: compressed, caption: "", timestamp: new Date().toLocaleTimeString() });
      };
      r.readAsDataURL(file);
    });
    e.target.value = "";
  }
  return (
    <>
      <input ref={ref} type="file" accept="image/*" capture="environment" multiple style={{ display:"none" }} onChange={handleChange} />
      <button onClick={() => ref.current?.click()}
        style={{ padding:"10px 14px", borderRadius:"8px", border: count > 0 ? `2px solid ${C.blue}` : `2px solid ${C.border2}`, background: count > 0 ? "#3b82f622" : C.border, color: count > 0 ? C.blue : C.dim, fontFamily:MONO, fontSize:"12px", cursor:"pointer", display:"flex", alignItems:"center", gap:"6px" }}>
        📷 {count > 0 ? count : "+"}
      </button>
    </>
  );
}

function Lightbox({ photo, onClose, onCaptionChange }) {
  if (!photo) return null;
  return (
    <div onClick={onClose} style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.94)", zIndex:200, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:"20px" }}>
      <img src={photo.dataUrl} alt="" onClick={e => e.stopPropagation()} style={{ maxWidth:"100%", maxHeight:"65vh", borderRadius:"10px", objectFit:"contain" }} />
      <div onClick={e => e.stopPropagation()} style={{ width:"100%", maxWidth:"500px", marginTop:"14px" }}>
        <input value={photo.caption || ""} onChange={e => onCaptionChange(e.target.value)} placeholder="Caption / location…" style={inputStyle} />
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:"10px" }}>
          <span style={{ fontFamily:MONO, fontSize:"11px", color:C.dim }}>{photo.timestamp}</span>
          <button onClick={onClose} style={{ background:C.amber, color:C.bg, border:"none", borderRadius:"8px", padding:"8px 20px", fontFamily:MONO, fontSize:"12px", fontWeight:"700", cursor:"pointer" }}>DONE</button>
        </div>
      </div>
    </div>
  );
}

// ─── Audit item ───────────────────────────────────────────────────────────────
function AuditItem({ item, value, note, photos, onValueChange, onNoteChange, onAddPhoto, onDeletePhoto, onViewPhoto }) {
  const [showNote, setShowNote] = useState(false);
  const { opts, colors } = OPTS[item.type] || OPTS.condition;
  const selColor = value ? colors[value] : C.dim;
  const hasValue = value && value !== "N/A";

  return (
    <div style={{ background:C.bg, border:`1px solid ${hasValue ? selColor + "44" : C.border}`, borderRadius:"10px", padding:"14px 16px", marginBottom:"10px" }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:"8px" }}>
        <span style={{ color:C.text, fontFamily:SANS, fontSize:"14px", flex:1, lineHeight:1.4 }}>{item.label}</span>
        {hasValue && <span style={{ width:"8px", height:"8px", borderRadius:"50%", background:selColor, flexShrink:0, marginTop:"5px" }} />}
      </div>
      <div style={{ display:"flex", flexWrap:"wrap", gap:"6px", marginTop:"10px" }}>
        {opts.map(opt => (
          <button key={opt} onClick={() => onValueChange(opt)}
            style={{ padding:"10px 14px", borderRadius:"8px", border: value === opt ? `2px solid ${colors[opt]}` : `2px solid ${C.border2}`, background: value === opt ? colors[opt] + "22" : C.border, color: value === opt ? colors[opt] : C.muted, fontFamily:MONO, fontSize:"12px", fontWeight: value === opt ? "700" : "400", cursor:"pointer", minWidth:"60px" }}>
            {opt}
          </button>
        ))}
        <button onClick={() => setShowNote(s => !s)}
          style={{ padding:"10px 14px", borderRadius:"8px", border: note ? "2px solid #a78bfa" : `2px solid ${C.border2}`, background: note ? "#a78bfa22" : C.border, color: note ? "#a78bfa" : C.dim, fontFamily:MONO, fontSize:"12px", cursor:"pointer" }}>
          {note ? "📝 Note" : "＋ Note"}
        </button>
        <PhotoBtn count={photos?.length || 0} onCapture={onAddPhoto} />
      </div>
      {showNote && (
        <textarea value={note || ""} onChange={e => onNoteChange(e.target.value)} placeholder="Observation note…"
          style={{ ...inputStyle, marginTop:"10px", minHeight:"70px", resize:"vertical" }} />
      )}
      <PhotoStrip photos={photos} onDelete={onDeletePhoto} onView={onViewPhoto} />
    </div>
  );
}

function FormField({ field, value, onChange }) {
  return (
    <div style={{ marginBottom:"16px" }}>
      <label style={{ color:C.muted, fontFamily:MONO, fontSize:"11px", letterSpacing:"0.08em", textTransform:"uppercase" }}>{field.label}</label>
      {field.type === "textarea"
        ? <textarea value={value || ""} onChange={e => onChange(e.target.value)} style={{ ...inputStyle, minHeight:"80px", resize:"vertical" }} />
        : field.type === "select"
          ? <select value={value || ""} onChange={e => onChange(e.target.value)} style={{ ...inputStyle, appearance:"none" }}>
              <option value="">— Select —</option>
              {field.options.map(o => <option key={o} value={o}>{o}</option>)}
            </select>
          : <input type={field.type} value={value || ""} onChange={e => onChange(e.target.value)} style={inputStyle} />
      }
    </div>
  );
}

function ScoreBadge({ score, total }) {
  if (!total) return null;
  const pct = Math.round(score / total * 100);
  const col = pct >= 80 ? C.green : pct >= 50 ? C.amber : C.red;
  return <span style={{ background:`${col}22`, border:`1px solid ${col}44`, borderRadius:"20px", padding:"2px 10px", color:col, fontFamily:MONO, fontSize:"11px" }}>{score}/{total} ✓</span>;
}

// ─── Cloud Settings ───────────────────────────────────────────────────────────
function CloudSettingsModal({ settings, onSave, onClose }) {
  const [draft, setDraft] = useState({ ...settings });
  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.7)", zIndex:300, display:"flex", alignItems:"center", justifyContent:"center", padding:"20px" }}>
      <div style={{ background:C.panel, border:`1px solid ${C.border2}`, borderRadius:"16px", padding:"28px", width:"100%", maxWidth:"480px" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:"24px" }}>
          <div>
            <div style={{ color:C.amber, fontFamily:MONO, fontSize:"11px", letterSpacing:"0.1em" }}>MICROSOFT 365</div>
            <h3 style={{ color:C.text, fontFamily:MONO, fontSize:"18px", margin:"4px 0 0", fontWeight:"700" }}>Cloud Settings</h3>
          </div>
          <button onClick={onClose} style={{ background:"none", border:"none", color:C.dim, cursor:"pointer", fontSize:"20px", lineHeight:1 }}>✕</button>
        </div>

        <div style={{ background:C.bg, border:`1px solid ${C.border}`, borderRadius:"10px", padding:"16px", marginBottom:"14px" }}>
          <div style={{ display:"flex", alignItems:"center", gap:"10px", marginBottom:"10px" }}>
            <span style={{ fontSize:"20px" }}>📁</span>
            <div>
              <div style={{ color:C.text, fontWeight:"600", fontSize:"14px" }}>OneDrive Folder</div>
              <div style={{ color:C.dim, fontSize:"12px" }}>Report saved as .txt file</div>
            </div>
          </div>
          <input value={draft.onedriveFolder || ""} onChange={e => setDraft(d => ({ ...d, onedriveFolder: e.target.value }))}
            placeholder="e.g. HNTAS Surveys" style={inputStyle} />
        </div>

        <div style={{ background:C.bg, border:`1px solid ${C.border}`, borderRadius:"10px", padding:"16px", marginBottom:"24px" }}>
          <div style={{ display:"flex", alignItems:"center", gap:"10px", marginBottom:"10px" }}>
            <span style={{ fontSize:"20px" }}>📧</span>
            <div>
              <div style={{ color:C.text, fontWeight:"600", fontSize:"14px" }}>Outlook Email</div>
              <div style={{ color:C.dim, fontSize:"12px" }}>Report emailed on archive</div>
            </div>
          </div>
          <input value={draft.emailTo || ""} onChange={e => setDraft(d => ({ ...d, emailTo: e.target.value }))}
            placeholder="e.g. surveys@hntas.org.uk" type="email" style={inputStyle} />
        </div>

        <div style={{ display:"flex", gap:"10px" }}>
          <button onClick={() => { onSave(draft); onClose(); }}
            style={{ flex:1, padding:"14px", background:C.amber, color:C.bg, border:"none", borderRadius:"8px", fontFamily:MONO, fontSize:"13px", fontWeight:"700", cursor:"pointer" }}>
            SAVE SETTINGS
          </button>
          <button onClick={onClose}
            style={{ padding:"14px 20px", background:C.border, color:C.muted, border:`1px solid ${C.border2}`, borderRadius:"8px", fontFamily:MONO, fontSize:"13px", cursor:"pointer" }}>
            Cancel
          </button>
        </div>

        <div style={{ marginTop:"14px", padding:"10px 14px", background:C.bg, borderRadius:"8px", border:`1px solid ${C.border}` }}>
          <div style={{ color:C.amber, fontFamily:MONO, fontSize:"10px", marginBottom:"4px" }}>⚠ REQUIRES M365 CONNECTION</div>
          <div style={{ color:C.dim, fontSize:"11px" }}>Ensure Microsoft 365 is connected in Claude settings before archiving.</div>
        </div>
      </div>
    </div>
  );
}

// ─── Photo Gallery ────────────────────────────────────────────────────────────
function PhotoGallery({ allPhotos, sections, onClose, onDelete, onCaptionChange }) {
  const grouped = {};
  allPhotos.forEach(p => {
    const k = `${p.sectionId}||${p.itemId}`;
    if (!grouped[k]) grouped[k] = { sectionId: p.sectionId, itemId: p.itemId, list: [] };
    grouped[k].list.push(p);
  });
  const sLabel = id => sections.find(s => s.id === id)?.title || id;
  const iLabel = (sId, iId) => sections.find(s => s.id === sId)?.items?.find(i => i.id === iId)?.label || iId;

  return (
    <div style={{ position:"fixed", inset:0, background:C.bg, zIndex:150, overflowY:"auto", padding:"20px" }}>
      <div style={{ maxWidth:"800px", margin:"0 auto" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:"24px" }}>
          <div>
            <div style={{ color:C.amber, fontFamily:MONO, fontSize:"11px", letterSpacing:"0.1em" }}>HNTAS AUDIT</div>
            <h2 style={{ color:C.text, fontFamily:MONO, margin:"4px 0 0", fontSize:"20px" }}>📷 Photo Log ({allPhotos.length})</h2>
          </div>
          <button onClick={onClose} style={{ background:C.border, border:`1px solid ${C.border2}`, borderRadius:"8px", color:C.muted, padding:"10px 18px", cursor:"pointer", fontFamily:MONO, fontSize:"12px" }}>← BACK</button>
        </div>
        {allPhotos.length === 0
          ? <div style={{ textAlign:"center", padding:"60px 20px", color:C.border2, fontFamily:MONO }}><div style={{ fontSize:"48px", marginBottom:"16px" }}>📷</div>No photos yet.</div>
          : Object.values(grouped).map(group => (
            <div key={`${group.sectionId}||${group.itemId}`} style={{ marginBottom:"28px" }}>
              <div style={{ color:C.dim, fontFamily:MONO, fontSize:"10px", letterSpacing:"0.1em" }}>{sLabel(group.sectionId).toUpperCase()}</div>
              <div style={{ color:C.text, fontSize:"14px", fontWeight:"600", marginBottom:"10px" }}>{iLabel(group.sectionId, group.itemId)}</div>
              <div style={{ display:"flex", flexWrap:"wrap", gap:"12px" }}>
                {group.list.map((p, i) => (
                  <div key={i} style={{ position:"relative" }}>
                    <img src={p.dataUrl} alt="" style={{ width:"140px", height:"105px", objectFit:"cover", borderRadius:"8px", border:`2px solid ${C.border}`, display:"block" }} />
                    <input value={p.caption || ""} onChange={e => onCaptionChange(p.sectionId, p.itemId, p.photoIdx, e.target.value)}
                      placeholder="Caption…" style={{ ...inputStyle, width:"140px", fontSize:"11px", padding:"6px 8px", marginTop:"4px" }} />
                    <div style={{ position:"absolute", top:"4px", right:"4px", background:"rgba(0,0,0,0.7)", borderRadius:"4px", padding:"2px 5px", color:C.muted, fontFamily:MONO, fontSize:"9px" }}>{p.timestamp}</div>
                    <button onClick={() => onDelete(p.sectionId, p.itemId, p.photoIdx)}
                      style={{ position:"absolute", top:"4px", left:"4px", width:"22px", height:"22px", borderRadius:"50%", background:C.red, border:"none", color:"#fff", fontSize:"11px", cursor:"pointer", fontWeight:"700", lineHeight:1 }}>✕</button>
                  </div>
                ))}
              </div>
              <div style={{ marginTop:"16px", borderBottom:`1px solid ${C.border}` }} />
            </div>
          ))
        }
      </div>
    </div>
  );
}

// ─── Archive Panel ────────────────────────────────────────────────────────────
function ArchivePanel({ onClose }) {
  const [archives, setArchives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewing, setViewing] = useState(null);

  useEffect(() => {
    (async () => {
      const ids = await store.getJSON("hntas_archive_index") || [];
      const loaded = [];
      for (const id of ids) {
        const rec = await store.getJSON(`hntas_archive_${id}`);
        if (rec) loaded.push({ id, ...rec });
      }
      setArchives(loaded.reverse());
      setLoading(false);
    })();
  }, []);

  async function del(id) {
    await store.del(`hntas_archive_${id}`);
    const ids = (await store.getJSON("hntas_archive_index") || []).filter(i => i !== id);
    await store.set("hntas_archive_index", ids);
    setArchives(p => p.filter(a => a.id !== id));
  }

  return (
    <div style={{ position:"fixed", inset:0, background:C.bg, zIndex:150, overflowY:"auto", padding:"20px" }}>
      <div style={{ maxWidth:"800px", margin:"0 auto" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:"24px" }}>
          <div>
            <div style={{ color:C.amber, fontFamily:MONO, fontSize:"11px", letterSpacing:"0.1em" }}>HNTAS AUDIT</div>
            <h2 style={{ color:C.text, fontFamily:MONO, margin:"4px 0 0", fontSize:"20px" }}>🗂️ Saved Surveys</h2>
          </div>
          <button onClick={onClose} style={{ background:C.border, border:`1px solid ${C.border2}`, borderRadius:"8px", color:C.muted, padding:"10px 18px", cursor:"pointer", fontFamily:MONO, fontSize:"12px" }}>← BACK</button>
        </div>

        {viewing && (
          <div style={{ background:C.panel, border:`1px solid ${C.border2}`, borderRadius:"12px", padding:"20px", marginBottom:"20px" }}>
            <div style={{ display:"flex", justifyContent:"space-between", marginBottom:"12px" }}>
              <span style={{ color:C.amber, fontFamily:MONO, fontSize:"11px" }}>REPORT</span>
              <button onClick={() => setViewing(null)} style={{ background:"none", border:"none", color:C.dim, cursor:"pointer", fontSize:"18px" }}>✕</button>
            </div>
            <textarea readOnly value={viewing} style={{ ...inputStyle, minHeight:"300px", fontSize:"11px", fontFamily:MONO, color:C.muted, resize:"vertical", marginTop:0 }} />
            <button onClick={() => navigator.clipboard.writeText(viewing)}
              style={{ marginTop:"10px", background:C.amber, color:C.bg, border:"none", borderRadius:"8px", padding:"10px 20px", fontFamily:MONO, fontSize:"12px", fontWeight:"700", cursor:"pointer" }}>COPY</button>
          </div>
        )}

        {loading
          ? <div style={{ textAlign:"center", padding:"40px", color:C.dim, fontFamily:MONO }}>Loading…</div>
          : archives.length === 0
            ? <div style={{ textAlign:"center", padding:"60px 20px", color:C.border2, fontFamily:MONO }}><div style={{ fontSize:"40px", marginBottom:"14px" }}>🗂️</div>No archived surveys yet.</div>
            : archives.map(a => (
              <div key={a.id} style={{ background:C.panel, border:`1px solid ${C.border}`, borderRadius:"12px", padding:"16px 20px", marginBottom:"12px" }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:"12px" }}>
                  <div style={{ flex:1 }}>
                    <div style={{ color:C.text, fontWeight:"600", fontSize:"14px" }}>{a.address || "No address"}</div>
                    <div style={{ display:"flex", gap:"10px", marginTop:"6px", flexWrap:"wrap", fontFamily:MONO, fontSize:"11px", color:C.dim }}>
                      <span>{a.buildingType}</span><span>·</span><span>{a.savedAt}</span><span>·</span><span>{a.completion}% complete</span><span>· 📷 {a.photoCount}</span>
                    </div>
                    {a.priority && <span style={{ display:"inline-block", marginTop:"6px", background:`${C.amber}22`, border:`1px solid ${C.amber}44`, borderRadius:"20px", padding:"2px 10px", color:C.amber, fontFamily:MONO, fontSize:"11px" }}>{a.priority}</span>}
                    {a.m365 && (
                      <div style={{ marginTop:"8px", fontFamily:MONO, fontSize:"11px", color: a.m365.success ? C.green : C.red }}>
                        {a.m365.success ? `✓ Saved to M365 — ${a.m365.done?.[0] || ""}` : `✗ M365: ${a.m365.error}`}
                      </div>
                    )}
                  </div>
                  <div style={{ display:"flex", gap:"8px", flexShrink:0 }}>
                    <button onClick={() => setViewing(a.report)} style={{ background:C.border, border:`1px solid ${C.border2}`, borderRadius:"8px", color:C.muted, padding:"8px 14px", cursor:"pointer", fontFamily:MONO, fontSize:"11px" }}>View</button>
                    <button onClick={() => del(a.id)} style={{ background:"#ef444422", border:"1px solid #ef444444", borderRadius:"8px", color:C.red, padding:"8px 14px", cursor:"pointer", fontFamily:MONO, fontSize:"11px" }}>Delete</button>
                  </div>
                </div>
              </div>
            ))
        }
      </div>
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function HNTASSurvey() {
  const [screen, setScreen]           = useState("loading");
  const [section, setSection]         = useState(0);
  const [buildingType, setBuildingType] = useState(null);
  const [formData, setFormData]       = useState({});
  const [auditData, setAuditData]     = useState({});
  const [noteData, setNoteData]       = useState({});
  const [photoData, setPhotoData]     = useState({});
  const [cloudSettings, setCloudSettings] = useState({ onedriveFolder: "HNTAS Surveys", emailTo: "" });
  const [saveStatus, setSaveStatus]   = useState(null); // null | saving | saved | error
  const [m365Status, setM365Status]   = useState(null); // null | uploading | success | error
  const [resumeInfo, setResumeInfo]   = useState(null);
  const [confirm, setConfirm]         = useState(null); // { message, onYes }
  const [showSettings, setShowSettings] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [showGallery, setShowGallery] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const [showExport, setShowExport]   = useState(false);
  const [lightbox, setLightbox]       = useState(null);
  const [archiveMsg, setArchiveMsg]   = useState(null);
  const topRef  = useRef(null);
  const saveRef = useRef(null);

  // ── Load on mount ──────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      const s = await store.getJSON("hntas_cloud_settings");
      if (s) setCloudSettings(s);
      const saved = await store.getJSON("hntas_survey_state");
      if (saved?.buildingType) { setResumeInfo(saved); setScreen("resume"); }
      else setScreen("select");
    })();
  }, []);

  // ── Resume ─────────────────────────────────────────────────────────────────
  async function resumeSurvey(saved) {
    setBuildingType(saved.buildingType);
    setFormData(saved.formData || {});
    setAuditData(saved.auditData || {});
    setNoteData(saved.noteData || {});
    const photos = {};
    const keys = await store.list("hntas_photo_");
    for (const k of keys) {
      const p = await store.getJSON(k);
      if (p) {
        const inner = k.replace("hntas_photo_", "");
        photos[inner] = p;
      }
    }
    setPhotoData(photos);
    setScreen("survey");
  }

  // ── Auto-save ──────────────────────────────────────────────────────────────
  const triggerSave = useCallback(() => {
    if (saveRef.current) clearTimeout(saveRef.current);
    saveRef.current = setTimeout(async () => {
      setSaveStatus("saving");
      const ok = await store.set("hntas_survey_state", { buildingType, formData, auditData, noteData, savedAt: new Date().toLocaleString() });
      for (const [key, photos] of Object.entries(photoData)) {
        if (photos.length > 0) await store.set(`hntas_photo_${key}`, photos);
      }
      setSaveStatus(ok ? "saved" : "error");
      setTimeout(() => setSaveStatus(null), 3000);
    }, 1500);
  }, [buildingType, formData, auditData, noteData, photoData]);

  useEffect(() => { if (screen === "survey") triggerSave(); }, [formData, auditData, noteData, photoData]);

  // ── Photo helpers ──────────────────────────────────────────────────────────
  const pk = (sId, iId) => `${sId}__${iId}`;
  const addPhoto = (sId, iId, p) => setPhotoData(d => { const k = pk(sId,iId); return { ...d, [k]: [...(d[k]||[]), p] }; });
  const delPhoto = (sId, iId, i) => setPhotoData(d => { const k = pk(sId,iId); return { ...d, [k]: (d[k]||[]).filter((_,j) => j!==i) }; });
  const capPhoto = (sId, iId, i, cap) => setPhotoData(d => { const k = pk(sId,iId); const a=[...(d[k]||[])]; a[i]={...a[i],caption:cap}; return {...d,[k]:a}; });

  const allPhotos = Object.entries(photoData).flatMap(([key, ps]) => {
    const [sId, ...rest] = key.split("__");
    return ps.map((ph, photoIdx) => ({ ...ph, sectionId: sId, itemId: rest.join("__"), photoIdx }));
  });

  // ── Completion ─────────────────────────────────────────────────────────────
  const secCompletion = s => {
    if (s.fields) return { score: s.fields.filter(f => formData[`${s.id}_${f.id}`]).length, total: s.fields.length };
    if (s.items)  return { score: s.items.filter(i => auditData[`${s.id}_${i.id}`]).length, total: s.items.length };
    return { score: 0, total: 0 };
  };
  const totalPct = () => {
    let sc = 0, tot = 0;
    SECTIONS.forEach(s => { const c = secCompletion(s); sc += c.score; tot += c.total; });
    return tot ? Math.round(sc / tot * 100) : 0;
  };

  // ── Report ─────────────────────────────────────────────────────────────────
  function generateReport() {
    const bt = BUILDING_TYPES.find(b => b.id === buildingType);
    const lines = [
      "═══════════════════════════════════════════════════",
      "       HNTAS SITE SURVEY AUDIT REPORT",
      "═══════════════════════════════════════════════════",
      `Building Type : ${bt?.icon} ${bt?.label}`,
      `Surveyor      : ${formData["property_surveyor"] || "—"}`,
      `Address       : ${formData["property_address"] || "—"}`,
      `Date / Time   : ${formData["property_survey_date"] || "—"} ${formData["property_survey_time"] || ""}`,
      `Completion    : ${totalPct()}%   Photos: ${allPhotos.length}`,
      "",
    ];
    SECTIONS.forEach(s => {
      lines.push(`─── ${s.icon} ${s.title} ───`);
      if (s.fields) s.fields.forEach(f => { const v = formData[`${s.id}_${f.id}`]; if (v) lines.push(`  ${f.label}: ${v}`); });
      if (s.items)  s.items.forEach(i => {
        const v = auditData[`${s.id}_${i.id}`];
        const n = noteData[`${s.id}_${i.id}`];
        const ph = (photoData[pk(s.id, i.id)] || []).length;
        if (v) lines.push(`  ${i.label}: ${v}${n ? ` | ${n}` : ""}${ph ? ` | 📷 ${ph}` : ""}`);
      });
      lines.push("");
    });
    return lines.join("\n");
  }

  // ── Archive ────────────────────────────────────────────────────────────────
  async function archiveSurvey() {
    const id   = Date.now().toString();
    const bt   = BUILDING_TYPES.find(b => b.id === buildingType);
    const report = generateReport();
    const record = {
      address: formData["property_address"] || "No address",
      buildingType: `${bt?.icon} ${bt?.label}`,
      completion: totalPct(),
      photoCount: allPhotos.length,
      priority: formData["summary_priority"] || null,
      savedAt: new Date().toLocaleString(),
      report,
    };
    await store.set(`hntas_archive_${id}`, record);
    const ids = await store.getJSON("hntas_archive_index") || [];
    await store.set("hntas_archive_index", [...ids, id]);

    // M365
    if (cloudSettings.onedriveFolder || cloudSettings.emailTo) {
      setM365Status("uploading");
      const result = await saveToM365(report, cloudSettings, record.address, formData["property_survey_date"]);
      setM365Status(result.success ? "success" : "error");
      await store.set(`hntas_archive_${id}`, { ...record, m365: result });
      setTimeout(() => setM365Status(null), 8000);
    }

    setArchiveMsg("Survey archived ✓");
    setTimeout(() => setArchiveMsg(null), 4000);
  }

  function promptNewSurvey() {
    setConfirm({
      message: "Archive the current survey and start a new one?",
      onYes: async () => {
        setConfirm(null);
        await archiveSurvey();
        await store.del("hntas_survey_state");
        const keys = await store.list("hntas_photo_");
        for (const k of keys) await store.del(k);
        setBuildingType(null); setFormData({}); setAuditData({}); setNoteData({}); setPhotoData({});
        setSection(0); setScreen("select");
      },
    });
  }

  const pct      = totalPct();
  const pctColor = pct >= 80 ? C.green : pct >= 50 ? C.amber : C.red;
  const cur      = SECTIONS[section];
  const GFonts   = `@import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;700&family=IBM+Plex+Sans:wght@300;400;600;700&display=swap');`;
  const GBase    = `::-webkit-scrollbar{width:4px}::-webkit-scrollbar-track{background:${C.panel}}::-webkit-scrollbar-thumb{background:${C.border2};border-radius:4px}*{box-sizing:border-box}`;

  // ── Loading ────────────────────────────────────────────────────────────────
  if (screen === "loading") return (
    <div style={{ minHeight:"100vh", background:C.bg, display:"flex", alignItems:"center", justifyContent:"center" }}>
      <style>{GFonts + GBase}</style>
      <div style={{ color:C.dim, fontFamily:MONO, fontSize:"13px" }}>Loading…</div>
    </div>
  );

  // ── Resume ─────────────────────────────────────────────────────────────────
  if (screen === "resume") {
    const bt = BUILDING_TYPES.find(b => b.id === resumeInfo?.buildingType);
    return (
      <div style={{ minHeight:"100vh", background:`linear-gradient(135deg,${C.bg},${C.panel},${C.bg})`, fontFamily:SANS, padding:"40px 20px", display:"flex", alignItems:"center", justifyContent:"center" }}>
        <style>{GFonts + GBase}</style>
        <div style={{ maxWidth:"460px", width:"100%", textAlign:"center" }}>
          <div style={{ display:"inline-block", background:C.amber, color:C.bg, fontFamily:MONO, fontSize:"11px", fontWeight:"700", letterSpacing:"0.15em", padding:"4px 14px", borderRadius:"4px", marginBottom:"20px" }}>HNTAS FIELD OPERATIONS</div>
          <h1 style={{ color:C.text, fontFamily:MONO, fontSize:"28px", fontWeight:"700", margin:"0 0 10px" }}>Resume Survey?</h1>
          <p style={{ color:C.dim, fontSize:"14px", marginBottom:"28px" }}>An in-progress survey was found.</p>
          <div style={{ background:C.panel, border:`1px solid ${C.border}`, borderRadius:"12px", padding:"20px", marginBottom:"20px", textAlign:"left" }}>
            <div style={{ color:C.muted, fontFamily:MONO, fontSize:"10px", letterSpacing:"0.08em", textTransform:"uppercase", marginBottom:"8px" }}>Last Session</div>
            <div style={{ color:C.text, fontWeight:"600" }}>{resumeInfo?.formData?.["property_address"] || "No address recorded"}</div>
            <div style={{ color:C.dim, fontFamily:MONO, fontSize:"11px", marginTop:"6px" }}>{bt?.icon} {bt?.label}</div>
            <div style={{ color:C.dim, fontFamily:MONO, fontSize:"11px", marginTop:"4px" }}>Saved: {resumeInfo?.savedAt}</div>
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:"12px" }}>
            <button onClick={() => resumeSurvey(resumeInfo)} style={{ padding:"15px", background:C.amber, color:C.bg, border:"none", borderRadius:"10px", fontFamily:MONO, fontSize:"14px", fontWeight:"700", cursor:"pointer" }}>RESUME SURVEY →</button>
            <button onClick={() => setScreen("select")} style={{ padding:"15px", background:C.border, color:C.muted, border:`1px solid ${C.border2}`, borderRadius:"10px", fontFamily:MONO, fontSize:"13px", cursor:"pointer" }}>Start New Survey</button>
          </div>
        </div>
      </div>
    );
  }

  // ── Building type select ───────────────────────────────────────────────────
  if (screen === "select") return (
    <div style={{ minHeight:"100vh", background:`linear-gradient(135deg,${C.bg},${C.panel},${C.bg})`, fontFamily:SANS, padding:"32px 20px", display:"flex", flexDirection:"column", alignItems:"center" }}>
      <style>{GFonts + GBase}</style>
      <div style={{ maxWidth:"720px", width:"100%" }}>
        <div style={{ textAlign:"center", marginBottom:"40px" }}>
          <div style={{ display:"inline-block", background:C.amber, color:C.bg, fontFamily:MONO, fontSize:"11px", fontWeight:"700", letterSpacing:"0.15em", padding:"4px 14px", borderRadius:"4px", marginBottom:"20px" }}>HNTAS FIELD OPERATIONS</div>
          <h1 style={{ color:C.text, fontFamily:MONO, fontSize:"clamp(22px,5vw,34px)", fontWeight:"700", margin:"0 0 12px" }}>Site Survey Audit</h1>
          <p style={{ color:C.dim, fontSize:"15px", margin:0 }}>Select the building type to begin</p>
        </div>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(190px,1fr))", gap:"12px" }}>
          {BUILDING_TYPES.map(bt => (
            <button key={bt.id} onClick={() => { setBuildingType(bt.id); setScreen("survey"); }}
              style={{ background:C.panel, border:`1px solid ${C.border}`, borderRadius:"12px", padding:"20px 16px", cursor:"pointer", textAlign:"left", transition:"border-color 0.15s,background 0.15s", display:"flex", flexDirection:"column", gap:"10px" }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = C.amber; e.currentTarget.style.background = "#f59e0b0a"; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = C.border; e.currentTarget.style.background = C.panel; }}>
              <span style={{ fontSize:"28px" }}>{bt.icon}</span>
              <span style={{ color:C.text, fontSize:"13px", fontWeight:"600", lineHeight:1.35 }}>{bt.label}</span>
            </button>
          ))}
        </div>
        <div style={{ display:"flex", justifyContent:"center", gap:"12px", marginTop:"24px" }}>
          <button onClick={() => setShowArchive(true)} style={{ background:"none", border:`1px solid ${C.border2}`, borderRadius:"8px", color:C.dim, padding:"10px 20px", cursor:"pointer", fontFamily:MONO, fontSize:"11px" }}>🗂️ Saved Surveys</button>
          <button onClick={() => setShowSettings(true)} style={{ background:"none", border:`1px solid ${C.border2}`, borderRadius:"8px", color:C.dim, padding:"10px 20px", cursor:"pointer", fontFamily:MONO, fontSize:"11px" }}>⚙️ Cloud Settings</button>
        </div>
      </div>
      {showArchive  && <ArchivePanel onClose={() => setShowArchive(false)} />}
      {showSettings && <CloudSettingsModal settings={cloudSettings} onSave={s => { setCloudSettings(s); store.set("hntas_cloud_settings", s); }} onClose={() => setShowSettings(false)} />}
    </div>
  );

  // ── Survey ─────────────────────────────────────────────────────────────────
  const bt = BUILDING_TYPES.find(b => b.id === buildingType);
  return (
    <div style={{ minHeight:"100vh", background:C.bg, fontFamily:SANS }}>
      <style>{GFonts + GBase}</style>

      {confirm && <ConfirmModal message={confirm.message} onYes={confirm.onYes} onNo={() => setConfirm(null)} />}
      {showSettings && <CloudSettingsModal settings={cloudSettings} onSave={s => { setCloudSettings(s); store.set("hntas_cloud_settings", s); }} onClose={() => setShowSettings(false)} />}
      {showGallery  && <PhotoGallery allPhotos={allPhotos} sections={SECTIONS} onClose={() => setShowGallery(false)} onDelete={delPhoto} onCaptionChange={capPhoto} />}
      {showArchive  && <ArchivePanel onClose={() => setShowArchive(false)} />}
      {lightbox     && <Lightbox photo={lightbox.photo} onClose={() => setLightbox(null)} onCaptionChange={cap => { capPhoto(lightbox.sId, lightbox.iId, lightbox.idx, cap); setLightbox(p => ({ ...p, photo: { ...p.photo, caption: cap } })); }} />}

      {/* TOP BAR */}
      <div style={{ background:C.panel, borderBottom:`1px solid ${C.border}`, padding:"0 16px", height:"60px", display:"flex", alignItems:"center", justifyContent:"space-between", position:"sticky", top:0, zIndex:100 }}>
        <div style={{ display:"flex", alignItems:"center", gap:"12px" }}>
          <button onClick={() => setShowSidebar(s => !s)} style={{ background:"none", border:"none", color:C.muted, cursor:"pointer", fontSize:"20px", padding:"4px" }}>☰</button>
          <div>
            <div style={{ color:C.amber, fontFamily:MONO, fontSize:"10px", letterSpacing:"0.1em" }}>HNTAS SITE SURVEY</div>
            <div style={{ color:C.text, fontSize:"13px", fontWeight:"600" }}>{bt?.icon} {bt?.label}</div>
          </div>
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:"8px" }}>
          {saveStatus === "saving" && <span style={{ color:C.amber, fontFamily:MONO, fontSize:"11px" }}>Saving…</span>}
          {saveStatus === "saved"  && <span style={{ color:C.green, fontFamily:MONO, fontSize:"11px" }}>Saved ✓</span>}
          {saveStatus === "error"  && <span style={{ color:C.red, fontFamily:MONO, fontSize:"11px" }}>Save failed</span>}
          <button onClick={() => setShowGallery(true)} style={{ background: allPhotos.length ? "#3b82f622" : C.border, border: allPhotos.length ? `1px solid ${C.blue}44` : `1px solid ${C.border2}`, borderRadius:"8px", padding:"6px 12px", color: allPhotos.length ? C.blue : C.dim, fontFamily:MONO, fontSize:"12px", cursor:"pointer" }}>
            📷 {allPhotos.length}
          </button>
          <div style={{ textAlign:"right" }}>
            <div style={{ color:pctColor, fontFamily:MONO, fontSize:"18px", fontWeight:"700" }}>{pct}%</div>
            <div style={{ color:C.dim, fontSize:"10px" }}>complete</div>
          </div>
          <button onClick={() => setShowExport(s => !s)} style={{ background:C.amber, color:C.bg, border:"none", borderRadius:"8px", padding:"8px 12px", fontFamily:MONO, fontSize:"12px", fontWeight:"700", cursor:"pointer" }}>EXPORT</button>
        </div>
      </div>

      {/* SIDEBAR */}
      {showSidebar && (
        <div style={{ position:"fixed", top:"60px", left:0, bottom:0, width:"280px", background:C.panel, borderRight:`1px solid ${C.border}`, overflowY:"auto", zIndex:90, padding:"16px 0" }}>
          <div style={{ padding:"0 16px 12px", borderBottom:`1px solid ${C.border}` }}>
            <div style={{ color:C.dim, fontFamily:MONO, fontSize:"10px", letterSpacing:"0.1em" }}>SECTIONS</div>
          </div>
          {SECTIONS.map((s, i) => {
            const comp = secCompletion(s);
            const sph  = Object.entries(photoData).filter(([k]) => k.startsWith(s.id + "__")).reduce((a,[,v]) => a + v.length, 0);
            const isA  = i === section;
            return (
              <button key={s.id} onClick={() => { setSection(i); setShowSidebar(false); topRef.current?.scrollIntoView(); }}
                style={{ display:"flex", alignItems:"center", gap:"12px", width:"100%", padding:"12px 16px", background: isA ? `${C.amber}11` : "none", border:"none", borderLeft: isA ? `3px solid ${C.amber}` : "3px solid transparent", cursor:"pointer", textAlign:"left" }}>
                <span style={{ fontSize:"16px" }}>{s.icon}</span>
                <div style={{ flex:1 }}>
                  <div style={{ color: isA ? C.amber : C.muted, fontSize:"13px", fontWeight: isA ? "600" : "400" }}>{s.title}</div>
                  <div style={{ color:C.dim, fontFamily:MONO, fontSize:"10px" }}>{comp.score}/{comp.total}{sph > 0 ? ` · 📷 ${sph}` : ""}</div>
                </div>
                {comp.score === comp.total && comp.total > 0 && <span style={{ color:C.green }}>✓</span>}
              </button>
            );
          })}
          <div style={{ padding:"14px", borderTop:`1px solid ${C.border}`, marginTop:"8px", display:"flex", flexDirection:"column", gap:"8px" }}>
            <button onClick={() => { setShowSettings(true); setShowSidebar(false); }} style={{ width:"100%", padding:"10px", background:`${C.amber}0a`, border:`1px solid ${C.amber}44`, borderRadius:"8px", color:C.amber, fontFamily:MONO, fontSize:"11px", cursor:"pointer" }}>⚙️ Cloud Settings</button>
            <button onClick={() => { setShowArchive(true); setShowSidebar(false); }} style={{ width:"100%", padding:"10px", background:C.border, border:`1px solid ${C.border2}`, borderRadius:"8px", color:C.muted, fontFamily:MONO, fontSize:"11px", cursor:"pointer" }}>🗂️ Saved Surveys</button>
            <button onClick={() => { setShowGallery(true); setShowSidebar(false); }} style={{ width:"100%", padding:"10px", background: allPhotos.length ? "#3b82f622" : C.border, border: allPhotos.length ? `1px solid ${C.blue}44` : `1px solid ${C.border2}`, borderRadius:"8px", color: allPhotos.length ? C.blue : C.dim, fontFamily:MONO, fontSize:"11px", cursor:"pointer" }}>📷 Photo Log ({allPhotos.length})</button>
            <button onClick={promptNewSurvey} style={{ width:"100%", padding:"10px", background:C.border, border:`1px solid ${C.border2}`, borderRadius:"8px", color:C.dim, fontFamily:MONO, fontSize:"11px", cursor:"pointer" }}>＋ New Survey</button>
          </div>
        </div>
      )}

      {/* MAIN CONTENT */}
      <div style={{ padding:"20px", maxWidth:"800px", margin:"0 auto" }} ref={topRef}>

        {/* M365 status */}
        {m365Status && (
          <div style={{ marginBottom:"14px", padding:"10px 16px", borderRadius:"8px", background: m365Status === "success" ? `${C.green}22` : m365Status === "uploading" ? `${C.amber}22` : `${C.red}22`, border:`1px solid ${(m365Status === "success" ? C.green : m365Status === "uploading" ? C.amber : C.red)}44`, color: m365Status === "success" ? C.green : m365Status === "uploading" ? C.amber : C.red, fontFamily:MONO, fontSize:"12px" }}>
            {m365Status === "uploading" ? "⏳ Saving to Microsoft 365…" : m365Status === "success" ? "✓ Saved to Microsoft 365" : "✗ Microsoft 365 save failed — check Cloud Settings"}
          </div>
        )}

        {/* Export panel */}
        {showExport && (
          <div style={{ background:C.panel, border:`1px solid ${C.amber}44`, borderRadius:"12px", padding:"20px", marginBottom:"20px" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:"12px" }}>
              <h3 style={{ color:C.amber, fontFamily:MONO, margin:0, fontSize:"13px" }}>AUDIT REPORT EXPORT</h3>
              <button onClick={() => setShowExport(false)} style={{ background:"none", border:"none", color:C.dim, cursor:"pointer", fontSize:"18px" }}>✕</button>
            </div>
            <textarea readOnly value={generateReport()} style={{ ...inputStyle, minHeight:"220px", fontSize:"11px", fontFamily:MONO, color:C.muted, resize:"vertical", marginTop:0 }} />
            <div style={{ display:"flex", gap:"10px", marginTop:"12px", flexWrap:"wrap", alignItems:"center" }}>
              <button onClick={() => navigator.clipboard.writeText(generateReport())} style={{ background:C.amber, color:C.bg, border:"none", borderRadius:"8px", padding:"10px 18px", fontFamily:MONO, fontSize:"12px", fontWeight:"700", cursor:"pointer" }}>COPY TO CLIPBOARD</button>
              <button onClick={archiveSurvey} style={{ background:`${C.green}22`, border:`1px solid ${C.green}44`, borderRadius:"8px", color:C.green, padding:"10px 16px", cursor:"pointer", fontFamily:MONO, fontSize:"12px" }}>
                {archiveMsg || "🗂️ Archive & Save to M365"}
              </button>
              <button onClick={() => setShowSettings(true)} style={{ background:C.border, border:`1px solid ${C.border2}`, borderRadius:"8px", color:C.muted, padding:"10px 14px", cursor:"pointer", fontFamily:MONO, fontSize:"11px" }}>⚙️ Cloud Settings</button>
            </div>
            {(cloudSettings.onedriveFolder || cloudSettings.emailTo) && (
              <div style={{ marginTop:"10px", padding:"8px 14px", background:C.bg, borderRadius:"8px", border:`1px solid ${C.border}`, fontFamily:MONO, fontSize:"11px", color:C.dim }}>
                {cloudSettings.onedriveFolder && <div>📁 OneDrive: {cloudSettings.onedriveFolder}</div>}
                {cloudSettings.emailTo        && <div>📧 Email: {cloudSettings.emailTo}</div>}
              </div>
            )}
          </div>
        )}

        {/* Section header */}
        <div style={{ marginBottom:"20px" }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
            <div>
              <div style={{ color:C.dim, fontFamily:MONO, fontSize:"10px", letterSpacing:"0.1em", marginBottom:"6px" }}>SECTION {section + 1} OF {SECTIONS.length}</div>
              <h2 style={{ color:C.text, fontFamily:MONO, fontSize:"20px", fontWeight:"700", margin:0, display:"flex", alignItems:"center", gap:"10px" }}>
                <span style={{ fontSize:"22px" }}>{cur.icon}</span>{cur.title}
              </h2>
            </div>
            <ScoreBadge {...secCompletion(cur)} />
          </div>
          <div style={{ marginTop:"14px", background:C.border, borderRadius:"4px", height:"4px" }}>
            <div style={{ height:"4px", borderRadius:"4px", background:C.amber, width:`${(section + 1) / SECTIONS.length * 100}%`, transition:"width 0.3s" }} />
          </div>
        </div>

        {archiveMsg && !showExport && (
          <div style={{ background:`${C.green}22`, border:`1px solid ${C.green}44`, borderRadius:"8px", padding:"10px 16px", marginBottom:"14px", color:C.green, fontFamily:MONO, fontSize:"12px" }}>{archiveMsg}</div>
        )}

        {/* Fields */}
        {cur.fields && (
          <div style={{ background:C.panel, border:`1px solid ${C.border}`, borderRadius:"12px", padding:"20px" }}>
            {cur.fields.map(f => (
              <FormField key={f.id} field={f} value={formData[`${cur.id}_${f.id}`]} onChange={v => setFormData(d => ({ ...d, [`${cur.id}_${f.id}`]: v }))} />
            ))}
            {cur.id === "summary" && (
              <button onClick={archiveSurvey} style={{ marginTop:"8px", width:"100%", padding:"14px", background:`${C.green}22`, border:`1px solid ${C.green}44`, borderRadius:"10px", color:C.green, fontFamily:MONO, fontSize:"13px", fontWeight:"700", cursor:"pointer" }}>
                {archiveMsg || "🗂️ Archive Survey & Save to M365"}
              </button>
            )}
          </div>
        )}

        {/* Audit items */}
        {cur.items && (
          <div>
            <div style={{ display:"flex", gap:"10px", marginBottom:"14px", padding:"10px 14px", background:C.panel, border:`1px solid ${C.border}`, borderRadius:"10px", flexWrap:"wrap" }}>
              {(OPTS[cur.items[0]?.type] || OPTS.condition).opts.map(opt => {
                const col = (OPTS[cur.items[0]?.type] || OPTS.condition).colors[opt];
                return <span key={opt} style={{ display:"flex", alignItems:"center", gap:"5px", color:C.dim, fontFamily:MONO, fontSize:"11px" }}><span style={{ width:"8px", height:"8px", borderRadius:"50%", background:col }} />{opt}</span>;
              })}
            </div>
            {cur.items.map(item => {
              const k = pk(cur.id, item.id);
              return (
                <AuditItem key={item.id} item={item}
                  value={auditData[`${cur.id}_${item.id}`]}
                  note={noteData[`${cur.id}_${item.id}`]}
                  photos={photoData[k] || []}
                  onValueChange={v => setAuditData(d => ({ ...d, [`${cur.id}_${item.id}`]: v }))}
                  onNoteChange={v => setNoteData(d => ({ ...d, [`${cur.id}_${item.id}`]: v }))}
                  onAddPhoto={p => addPhoto(cur.id, item.id, p)}
                  onDeletePhoto={i => delPhoto(cur.id, item.id, i)}
                  onViewPhoto={(p, i) => setLightbox({ photo:p, sId:cur.id, iId:item.id, idx:i })}
                />
              );
            })}
          </div>
        )}

        {/* Navigation */}
        <div style={{ display:"flex", gap:"12px", marginTop:"24px", paddingBottom:"40px" }}>
          <button onClick={() => { setSection(s => Math.max(0, s - 1)); topRef.current?.scrollIntoView(); }} disabled={section === 0}
            style={{ flex:1, padding:"16px", background: section === 0 ? C.bg : C.border, border:`1px solid ${C.border2}`, borderRadius:"10px", color: section === 0 ? C.border2 : C.muted, fontFamily:MONO, fontSize:"13px", cursor: section === 0 ? "not-allowed" : "pointer" }}>← PREV</button>
          <button onClick={() => setShowSidebar(true)} style={{ padding:"16px 20px", background:C.bg, border:`1px solid ${C.border2}`, borderRadius:"10px", color:C.dim, fontFamily:MONO, fontSize:"13px", cursor:"pointer" }}>☰</button>
          <button onClick={() => { setSection(s => Math.min(SECTIONS.length - 1, s + 1)); topRef.current?.scrollIntoView(); }} disabled={section === SECTIONS.length - 1}
            style={{ flex:1, padding:"16px", background: section === SECTIONS.length - 1 ? C.bg : C.amber, border:"none", borderRadius:"10px", color: section === SECTIONS.length - 1 ? C.border2 : C.bg, fontFamily:MONO, fontSize:"13px", fontWeight:"700", cursor: section === SECTIONS.length - 1 ? "not-allowed" : "pointer" }}>NEXT →</button>
        </div>
      </div>
    </div>
  );
}
