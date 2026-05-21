import dotenv from "dotenv";
import axios from "axios";
import { createClient } from "@supabase/supabase-js";
import ws from "ws";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "../server/.env") });

const { SCRAPE_DO_API_KEY, DEEPSEEK_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;

async function testScrapeDo() {
  if (!SCRAPE_DO_API_KEY || SCRAPE_DO_API_KEY.includes("YOUR_")) return false;
  const params = new URLSearchParams({
    token: SCRAPE_DO_API_KEY,
    url: "https://httpbin.org/anything",
  });
  const response = await axios.get(`https://api.scrape.do/?${params.toString()}`, {
    timeout: 30000,
    validateStatus: () => true,
  });
  return response.status === 200;
}

async function testDeepSeek() {
  if (!DEEPSEEK_API_KEY || DEEPSEEK_API_KEY.includes("YOUR_")) return false;
  const response = await axios.post(
    "https://api.deepseek.com/chat/completions",
    {
      model: "deepseek-chat",
      messages: [{ role: "user", content: "Say ping" }],
      max_tokens: 5,
    },
    { headers: { Authorization: `Bearer ${DEEPSEEK_API_KEY}` } },
  );
  return Boolean(response.data?.choices);
}

async function testSupabase() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return false;
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
    realtime: { transport: ws },
  });
  const { error } = await supabase.from("prospects").select("count", { count: "exact", head: true });
  if (error && !error.message.includes("does not exist")) return false;
  return true;
}

const sd = await testScrapeDo();
const ds = await testDeepSeek();
const sb = await testSupabase();
console.log({ scrape_do: sd, deepseek: ds, supabase: sb });
process.exit(sd && ds && sb ? 0 : 1);
