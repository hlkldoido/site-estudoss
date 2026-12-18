const express = require("express");
const serverless = require("serverless-http");
const { Pool } = require("pg");

const app = express();
const router = express.Router();
app.use(express.json({ limit: "1mb" }));

// Netlify Database sets NETLIFY_DB_URL. You can alternatively use DATABASE_URL
// from a PostgreSQL provider if your Netlify plan does not include Netlify Database.
const connectionString = process.env.NETLIFY_DB_URL || process.env.DATABASE_URL;
if (!connectionString) {
  console.error("Missing NETLIFY_DB_URL or DATABASE_URL environment variable.");
}
const pool = connectionString ? new Pool({
  connectionString,
  ssl: process.env.PGSSL === "disable" ? false : { rejectUnauthorized: false },
  max: 3,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 10000
}) : null;

async function ensureDatabase() {
  if (!pool) throw new Error("Banco não configurado. Defina NETLIFY_DB_URL ou DATABASE_URL nas variáveis de ambiente.");
  await pool.query("SELECT 1");
}
const run = async (sql, params=[]) => { await ensureDatabase(); return pool.query(sql, params); };

router.get("/health", async (req,res) => {
  try { await ensureDatabase(); res.json({ok:true,database:"connected"}); }
  catch(e) { res.status(503).json({ok:false,error:e.message}); }
});

router.get("/dashboard", async (req,res) => {
  try {
    await ensureDatabase();
    const [g,d,p] = await Promise.all([
      pool.query("SELECT * FROM goals ORDER BY CASE id WHEN 'javascript' THEN 1 WHEN 'python' THEN 2 WHEN 'html' THEN 3 ELSE 4 END"),
      pool.query("SELECT date::text AS date, studied, language, minutes, notes FROM study_days ORDER BY date DESC"),
      pool.query("SELECT * FROM projects ORDER BY id DESC")
    ]);
    res.json({goals:g.rows,days:d.rows,projects:p.rows});
  } catch(e) { res.status(500).json({error:e.message || "Falha ao carregar painel."}); }
});

router.put("/goals/:id", async (req,res) => {
  const {progress}=req.body || {};
  if(!Number.isInteger(progress)||progress<0||progress>100) return res.status(400).json({error:"Progresso deve ser de 0 a 100."});
  try {
    const r=await run("UPDATE goals SET progress=$1 WHERE id=$2 RETURNING *",[progress,req.params.id]);
    if(!r.rowCount)return res.status(404).json({error:"Meta não encontrada."});
    res.json(r.rows[0]);
  } catch(e){res.status(500).json({error:e.message});}
});

router.post("/days", async (req,res) => {
  const {date,studied,language,minutes,notes}=req.body||{};
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date||""))return res.status(400).json({error:"Data inválida."});
  if(typeof studied!=="boolean")return res.status(400).json({error:"Informe se estudou."});
  const mins=Math.max(0,Math.min(1440,Number(minutes)||0));
  try {
    const r=await run(`INSERT INTO study_days(date,studied,language,minutes,notes)
      VALUES($1::date,$2,$3,$4,$5)
      ON CONFLICT(date) DO UPDATE SET studied=EXCLUDED.studied,language=EXCLUDED.language,minutes=EXCLUDED.minutes,notes=EXCLUDED.notes
      RETURNING date::text AS date,studied,language,minutes,notes`,
      [date,studied,language||"",mins,String(notes||"").slice(0,2000)]);
    await run(`UPDATE goals g SET study_days = (
      SELECT COUNT(*)::int FROM study_days d
      WHERE d.studied = TRUE AND CASE LOWER(COALESCE(d.language,''))
        WHEN 'javascript' THEN 'javascript' WHEN 'python' THEN 'python'
        WHEN 'html' THEN 'html' WHEN 'css' THEN 'css' ELSE '' END = g.id
    )`);
    res.json(r.rows[0]);
  }catch(e){res.status(500).json({error:e.message});}
});

router.delete("/days/:date", async (req,res) => {
  try {
    await run("DELETE FROM study_days WHERE date=$1::date",[req.params.date]);
    await run(`UPDATE goals g SET study_days = (
      SELECT COUNT(*)::int FROM study_days d
      WHERE d.studied = TRUE AND CASE LOWER(COALESCE(d.language,''))
        WHEN 'javascript' THEN 'javascript' WHEN 'python' THEN 'python'
        WHEN 'html' THEN 'html' WHEN 'css' THEN 'css' ELSE '' END = g.id
    )`);
    res.json({ok:true});
  }
  catch(e){res.status(500).json({error:e.message});}
});

router.post("/projects", async (req,res) => {
  const p=req.body||{};
  if(!String(p.name||"").trim())return res.status(400).json({error:"Dê um nome ao projeto."});
  try {
    const r=await run(`INSERT INTO projects(name,description,language,github,code,status)
      VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
      [String(p.name).slice(0,100),String(p.description||"").slice(0,2000),String(p.language||""),
       String(p.github||"").slice(0,500),String(p.code||"").slice(0,30000),String(p.status||"Em andamento")]);
    res.json(r.rows[0]);
  }catch(e){res.status(500).json({error:e.message});}
});

router.put("/projects/:id", async (req,res) => {
  const p=req.body||{};
  try {
    const r=await run(`UPDATE projects SET name=$1,description=$2,language=$3,github=$4,code=$5,status=$6
      WHERE id=$7 RETURNING *`,
      [String(p.name||"").slice(0,100),String(p.description||"").slice(0,2000),String(p.language||""),
       String(p.github||"").slice(0,500),String(p.code||"").slice(0,30000),String(p.status||"Em andamento"),req.params.id]);
    if(!r.rowCount)return res.status(404).json({error:"Projeto não encontrado."});
    res.json(r.rows[0]);
  }catch(e){res.status(500).json({error:e.message});}
});

router.delete("/projects/:id", async (req,res) => {
  try { await run("DELETE FROM projects WHERE id=$1",[req.params.id]); res.json({ok:true}); }
  catch(e){res.status(500).json({error:e.message});}
});

router.post("/projects/:id/evaluate", async (req,res) => {
  if(!process.env.OPENAI_API_KEY)return res.status(503).json({error:"Avaliação por IA não configurada. Defina OPENAI_API_KEY nas variáveis de ambiente da Netlify."});
  try {
    const result=await run("SELECT * FROM projects WHERE id=$1",[req.params.id]);
    if(!result.rowCount)return res.status(404).json({error:"Projeto não encontrado."});
    const p=result.rows[0];
    if(!String(p.code||"").trim()&&!String(p.description||"").trim())return res.status(400).json({error:"Adicione uma descrição ou código antes de avaliar."});
    const response=await fetch("https://api.openai.com/v1/chat/completions",{
      method:"POST",
      headers:{"Authorization":`Bearer ${process.env.OPENAI_API_KEY}`,"Content-Type":"application/json"},
      body:JSON.stringify({
        model:process.env.OPENAI_MODEL||"gpt-4o-mini",temperature:0.4,
        messages:[
          {role:"system",content:"Você é uma mentora de programação que avalia projetos de estudantes com rigor construtivo. Responda em português e Markdown. Analise organização, estrutura, boas práticas, possíveis erros (separe erros confirmados de hipóteses), eficiência, criatividade e melhorias práticas. Não afirme ter executado testes."},
          {role:"user",content:`Nome: ${p.name}\nLinguagem: ${p.language}\nDescrição: ${p.description}\nGitHub: ${p.github}\nCódigo:\n${String(p.code||"").slice(0,22000)}`}
        ]
      })
    });
    const data=await response.json();
    if(!response.ok)return res.status(response.status).json({error:data.error?.message||"Falha na API de IA."});
    res.json({evaluation:data.choices?.[0]?.message?.content||"A IA não retornou avaliação."});
  }catch(e){res.status(500).json({error:"Não foi possível avaliar o projeto."});}
});

app.use("/api/", router);
app.get("*",(req,res)=>res.status(404).json({error:"Rota não encontrada."}));
exports.handler=serverless(app);
