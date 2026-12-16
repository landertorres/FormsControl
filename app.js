(() => {
  "use strict";
  const cfg = window.APP_CONFIG || {};
  const configured = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY;
  const supabase = configured && window.supabase ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
  const $ = id => document.getElementById(id);
  let clubs = [], pendingWorkbook = null, currentUser = null, isAdmin = false;

  document.querySelectorAll(".tab").forEach(btn => btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(x => x.classList.toggle("active", x === btn));
    document.querySelectorAll(".view").forEach(x => x.classList.toggle("active", x.id === btn.dataset.tab));
  }));
  $("settingsBtn").addEventListener("click", async () => { $("authError").textContent=""; $("adminDialog").showModal(); await refreshSession(); });
  $("closeDialog").addEventListener("click", () => $("adminDialog").close());
  $("loginForm").addEventListener("submit", login);
  $("logoutBtn").addEventListener("click", logout);
  $("excelInput").addEventListener("change", handleExcel);
  $("importBtn").addEventListener("click", publishWorkbook);
  $("searchInput").addEventListener("input", renderClubs);
  $("regionFilter").addEventListener("change", renderClubs);
  $("systemFilter").addEventListener("change", renderClubs);

  const normalize = v => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase().replace(/[\s_-]+/g,"");
  function field(row,names) {
    const keys=Object.keys(row||{});
    for(const n of names){const k=keys.find(x=>normalize(x)===normalize(n));if(k!==undefined)return row[k];}
    return "";
  }
  function cleanStatus(v) {
    const s=normalize(v);
    if(["concluido","concluida","liberado","liberada","aprovado","aprovada"].includes(s)) return "CONCLUÍDO";
    if(["recusado","recusada","dadosdivergentes","divergente"].includes(s)) return "RECUSADO";
    if(["pendente","aguardandoliberacao","aguardandoliberacao"].includes(s)) return "PENDENTE";
    return "PENDENTE";
  }
  function cleanCategory(v) {
    const s=normalize(v);
    if(s.includes("aventureiro"))return "AVENTUREIROS";
    if(s.includes("desbravador"))return "DESBRAVADORES";
    if(s.includes("jov"))return "JOVENS";
    return "";
  }
  function showError(m){$("authError").textContent=m||"";}
  async function refreshSession(){
    if(!supabase){$("loginPanel").hidden=false;$("importPanel").hidden=true;showError("Configure a URL e a chave pública do Supabase em config.js.");return;}
    const {data,error}=await supabase.auth.getSession();if(error){showError(error.message);return;}
    currentUser=data.session?.user||null;
    if(!currentUser){$("loginPanel").hidden=false;$("importPanel").hidden=true;return;}
    const {data:role,error:roleError}=await supabase.from("user_roles").select("role").eq("user_id",currentUser.id).maybeSingle();
    isAdmin=!roleError&&role?.role==="admin";
    if(!isAdmin){$("loginPanel").hidden=true;$("importPanel").hidden=true;showError("Usuário autenticado sem permissão de administrador.");return;}
    showError("");$("loginPanel").hidden=true;$("importPanel").hidden=false;$("signedInEmail").textContent=currentUser.email||"Administrador";
  }
  async function login(e){
    e.preventDefault();showError("");if(!supabase)return showError("Configure o Supabase em config.js.");
    const {error}=await supabase.auth.signInWithPassword({email:$("emailInput").value.trim(),password:$("passwordInput").value});
    if(error)return showError("Não foi possível entrar: "+error.message);await refreshSession();
  }
  async function logout(){
    if(supabase)await supabase.auth.signOut();currentUser=null;isAdmin=false;
    $("loginPanel").hidden=false;$("importPanel").hidden=true;$("passwordInput").value="";showError("");
  }
  async function loadData(){
    if(!supabase){$("dashboardMessage").textContent="Configure o Supabase em config.js para carregar os dados.";return;}
    const {data,error}=await supabase.from("clubes").select("id,nome,regiao,ministerio,status,distrito,cargo,motivo").order("nome");
    if(error){$("dashboardMessage").textContent="Erro ao carregar. Verifique se executou a atualização do SQL no Supabase."; $("cadastroMessage").textContent=error.message;return;}
    clubs=data||[];renderClubs();renderDashboard(clubs);
    $("lastUpdate").textContent="Dados sincronizados";$("dashboardMessage").textContent="";
  }
  function renderDashboard(rows){
    const map={AVENTUREIROS:{p:"av",total:0,"CONCLUÍDO":0,PENDENTE:0,RECUSADO:0},DESBRAVADORES:{p:"db",total:0,"CONCLUÍDO":0,PENDENTE:0,RECUSADO:0},JOVENS:{p:"jo",total:0,"CONCLUÍDO":0,PENDENTE:0,RECUSADO:0}};
    rows.forEach(r=>{const cat=cleanCategory(r.ministerio);if(!cat||!map[cat])return;const s=cleanStatus(r.status);map[cat].total++;map[cat][s]++;});
    Object.values(map).forEach(x=>{const p=x.p;$(p+"-total").textContent=x.total;$(p+"-total-line").textContent=x.total;$(p+"-pendente").textContent=x.PENDENTE;$(p+"-concluido").textContent=x["CONCLUÍDO"];$(p+"-recusado").textContent=x.RECUSADO;});
  }
  function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  function renderClubs(){
    const q=normalize($("searchInput").value),region=$("regionFilter").value,status=$("systemFilter").value;
    const regions=[...new Set(clubs.map(c=>c.regiao).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
    const sel=$("regionFilter"),old=sel.value;sel.innerHTML='<option value="">Todas as regiões</option>'+regions.map(r=>`<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join("");sel.value=regions.includes(old)?old:"";
    const filtered=clubs.filter(c=>(normalize(c.nome).includes(q)||normalize(c.regiao).includes(q))&&(!region||c.regiao===region)&&(!status||cleanStatus(c.status)===status));
    $("clubCount").textContent=`${filtered.length} registros`;
    $("clubTableBody").innerHTML=filtered.length?filtered.map(c=>{
      const st=cleanStatus(c.status), editable=isAdmin?`<select class="status-editor" data-id="${c.id}" aria-label="Alterar status de ${escapeHtml(c.nome)}"><option ${st==="CONCLUÍDO"?"selected":""}>CONCLUÍDO</option><option ${st==="PENDENTE"?"selected":""}>PENDENTE</option><option ${st==="RECUSADO"?"selected":""}>RECUSADO</option></select>`:`<span class="status ${st.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()}">${st}</span>`;
      const motiveCell = st === "RECUSADO"
        ? (isAdmin ? `<input class="motive-editor" data-id="${c.id}" value="${escapeHtml(c.motivo||"")}" placeholder="Informe o motivo" aria-label="Motivo da recusa de ${escapeHtml(c.nome)}">` : `<span>${escapeHtml(c.motivo||"Não informado")}</span>`)
        : `<span class="muted">—</span>`;
      return `<tr><td>${escapeHtml(c.nome)}</td><td>${escapeHtml(c.regiao)}</td><td>${editable}</td><td>${motiveCell}</td></tr>`;
    }).join(""):'<tr><td colspan="4" class="empty">Nenhum clube encontrado.</td></tr>';
    document.querySelectorAll(".status-editor").forEach(el=>el.addEventListener("change",()=>updateStatus(el.dataset.id,el.value,el)));
    document.querySelectorAll(".motive-editor").forEach(el=>el.addEventListener("change",()=>updateMotive(el.dataset.id,el.value,el)));
  }
  async function updateStatus(id,status,control){
    if(!supabase||!isAdmin)return;
    let motivo = (clubs.find(c=>c.id===id)?.motivo)||"";
    if(status === "RECUSADO"){
      motivo = window.prompt("Informe o motivo da recusa (obrigatório):", motivo);
      if(motivo === null){control.value=cleanStatus(clubs.find(c=>c.id===id)?.status);return;}
      motivo=motivo.trim();
      if(!motivo){alert("Para marcar como RECUSADO, informe o motivo.");control.value=cleanStatus(clubs.find(c=>c.id===id)?.status);return;}
    }
    control.disabled=true;
    const update = status === "RECUSADO" ? {status,motivo} : {status};
    const {error}=await supabase.from("clubes").update(update).eq("id",id);
    if(error){alert("Não foi possível atualizar o status: "+error.message);control.disabled=false;return;}
    const row=clubs.find(c=>c.id===id);if(row){row.status=status;if(status==="RECUSADO")row.motivo=motivo;}
    renderDashboard(clubs);renderClubs();
  }
  async function updateMotive(id,motivo,control){
    if(!supabase||!isAdmin)return;
    motivo=String(motivo||"").trim();
    if(!motivo){alert("O motivo é obrigatório para um cadastro RECUSADO.");control.value=clubs.find(c=>c.id===id)?.motivo||"";return;}
    control.disabled=true;
    const {error}=await supabase.from("clubes").update({motivo}).eq("id",id);
    if(error){alert("Não foi possível salvar o motivo: "+error.message);control.disabled=false;return;}
    const row=clubs.find(c=>c.id===id);if(row)row.motivo=motivo;
    control.disabled=false;
  }
  
async function handleExcel(e) {
  const file = e.target.files?.[0];
  pendingWorkbook = null;
  $("importBtn").disabled = true;
  $("preview").hidden = true;
  if (!file) return;

  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });

    // Localiza as duas abas necessárias
    const dashboardName = wb.SheetNames.find(
      n => normalize(n) === "dashboarddados"
    );

    const cadastroName = wb.SheetNames.find(
      n => normalize(n) === "cadastro"
    );

    if (!dashboardName) {
      throw new Error('Não encontrei a aba "Dashboard_dados".');
    }

    if (!cadastroName) {
      throw new Error('Não encontrei a aba "Cadastro".');
    }

    const dashboardRows = XLSX.utils.sheet_to_json(
      wb.Sheets[dashboardName],
      { defval: "" }
    );

    const cadastroRows = XLSX.utils.sheet_to_json(
      wb.Sheets[cadastroName],
      { defval: "" }
    );

    console.log("MINISTÉRIOS NA DASHBOARD:", 
    dashboardRows.map(r => field(r, ["MINISTÉRIO", "MINISTERIO"]))
   );

   console.log("MINISTÉRIOS NA ABA CADASTRO:", 
   cadastroRows.map(r => field(r, ["MINISTÉRIO", "MINISTERIO"]))
   );

    // Normaliza o nome para relacionar os registros
    const clubKey = value =>
      normalize(value).replace(/[^a-z0-9]/g, "");

    // Armazena TODOS os motivos por clube
    const motivosPorClube = new Map();
    const recusadosPorClube = new Set();

    function adicionarMotivo(clube, motivo, status) {
      const key = clubKey(clube);
      const texto = String(motivo || "").trim();

      if (!key) return;

      if (cleanStatus(status) === "RECUSADO" || texto) {
        recusadosPorClube.add(key);
      }

      if (!texto) return;

      if (!motivosPorClube.has(key)) {
        motivosPorClube.set(key, []);
      }

      const lista = motivosPorClube.get(key);

      if (!lista.some(x => normalize(x) === normalize(texto))) {
        lista.push(texto);
      }
    }

    // Lê motivos que eventualmente já estejam no Dashboard_dados
    dashboardRows.forEach(r => {
      adicionarMotivo(
        field(r, ["CLUBE/SOCIEDADE", "Clube/Sociedade", "Clube"]),
        field(r, ["MOTIVO"]),
        field(r, ["STATUS"])
      );
    });

    // Lê TODOS os motivos da aba Cadastro
    cadastroRows.forEach(r => {
      adicionarMotivo(
        field(r, ["CLUBE/SOCIEDADE", "Clube/Sociedade", "Clube"]),
        field(r, ["MOTIVO"]),
        field(r, ["STATUS"])
      );
    });

    // Monta a relação principal de clubes
    const parsed = dashboardRows.map(r => {
      const nome = String(
        field(r, ["CLUBE/SOCIEDADE", "Clube/Sociedade", "Clube", "Nome"])
      ).trim();

      const key = clubKey(nome);
      const motivos = motivosPorClube.get(key) || [];

      let status = cleanStatus(field(r, ["STATUS"]));

      // Se houver registro recusado vinculado ao clube,
      // o status do clube será RECUSADO.
      if (recusadosPorClube.has(key)) {
        status = "RECUSADO";
      }

      return {
        nome,
        regiao: String(field(r, ["REGIÃO", "REGIAO"])).trim(),
        ministerio: cleanCategory(
          field(r, ["MINISTÉRIO", "MINISTERIO"])
        ),
        status,
        distrito: String(field(r, ["DISTRITO"])).trim(),
        cargo: String(field(r, ["CARGO"])).trim(),
        motivo: motivos.join(" | ")
      };
    }).filter(r => r.nome && r.regiao && r.ministerio);

    if (!parsed.length) {
      throw new Error("Não encontrei clubes válidos na aba Dashboard_dados.");
    }

    const totalMotivos = parsed.filter(r => r.motivo).length;
    const totalRecusados = parsed.filter(
      r => r.status === "RECUSADO"
    ).length;

    pendingWorkbook = {
      clubs: parsed,
      fileName: file.name
    };

    $("fileInfo").textContent =
      `${file.name} — ${parsed.length} clubes encontrados.`;

    $("preview").hidden = false;
    $("preview").innerHTML = `
      <strong>Prévia da importação</strong>
      <p>Clubes/Sociedades: ${parsed.length}</p>
      <p>Ministérios: ${
        [...new Set(parsed.map(x => x.ministerio))].join(", ")
      }</p>
      <p>Concluídos: ${
        parsed.filter(x => x.status === "CONCLUÍDO").length
      }</p>
      <p>Pendentes: ${
        parsed.filter(x => x.status === "PENDENTE").length
      }</p>
      <p>Recusados: ${totalRecusados}</p>
      <p>Clubes com motivo registrado: ${totalMotivos}</p>
      <p>Todos os motivos da aba Cadastro serão importados.</p>
      <p>A nova importação substituirá os dados anteriores.</p>
    `;

    $("importBtn").disabled = false;
    $("importStatus").textContent =
      "Confira a prévia e clique em Importar e atualizar sistema.";

  } catch (err) {
    $("fileInfo").textContent = file.name;
    $("importStatus").textContent = err.message;
  }
}

  async function publishWorkbook(){
    if(!supabase||!isAdmin||!pendingWorkbook)return;
    $("importBtn").disabled=true;$("importStatus").textContent="Atualizando dados...";
    try{
      // Substituição total conforme regra definida: a nova planilha passa a ser a fonte oficial.
      const del=await supabase.from("clubes").delete().not("id","is",null);if(del.error)throw del.error;
      for(let i=0;i<pendingWorkbook.clubs.length;i+=500){
        const {error}=await supabase.from("clubes").insert(pendingWorkbook.clubs.slice(i,i+500));if(error)throw error;
      }
      $("importStatus").textContent="Importação concluída. Todos os visitantes já podem consultar os dados atualizados.";
      pendingWorkbook=null;$("excelInput").value="";$("fileInfo").textContent="Nenhum arquivo selecionado.";$("preview").hidden=true;
      await loadData();
    }catch(err){$("importStatus").textContent="Falha na importação: "+(err.message||"erro desconhecido");$("importBtn").disabled=false;}
  }
  if(supabase)supabase.auth.onAuthStateChange(()=>{});
  loadData();
})();
