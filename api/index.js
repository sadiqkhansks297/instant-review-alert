/**
 * Vercel serverless function entry point.
 *
 * TanStack Start (cloudflare: false) builds a Web Fetch API handler at
 * dist/server/server.js.  Vercel needs a Node.js (req, res) handler,
 * so this file bridges the gap using srvx's toNodeHandler utility.
 *
 * srvx is already a transitive dependency via @tanstack/start-plugin-core,
 * so no extra install is needed.
 */

import handler from "../dist/server/server.js";
import { toNodeHandler } from "srvx/node";

// toNodeHandler converts a Web Fetch API handler ({ fetch(req) })
// into a standard Node.js (req, res) callback for Vercel Serverless Functions.
export default toNodeHandler((request) =>
  handler.fetch(request, process.env)
);
