import express from "express";
import cors from "cors";
import { Client } from "@notionhq/client";

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

const PORT = process.env.PORT || 3000;

/* ================================
   ENV VALIDATION
================================ */

const NOTION_TOKEN = process.env.NOTION_TOKEN;
if (!NOTION_TOKEN) {
  console.error("❌ Missing NOTION_TOKEN");
  process.exit(1);
}

// Optional but strongly recommended
const MCP_API_KEY = process.env.MCP_API_KEY || null;

/* ================================
   NOTION CLIENT
================================ */

const notion = new Client({
  auth: NOTION_TOKEN,
  notionVersion: "2025-09-03" // required for new data model
});

/* ================================
   HELPERS
================================ */

function requireApiKey(req, res) {
  if (!MCP_API_KEY) return true; // dev mode

  const headerKey = req.get("x-api-key");
  if (!headerKey || headerKey !== MCP_API_KEY) {
    res.status(401).json({ error: "Unauthorized (invalid API key)" });
    return false;
  }
  return true;
}

function badRequest(res, message) {
  return res.status(400).json({ error: message });
}

/* ================================
   ROUTES
================================ */

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

/**
 * POST /mcp
 * body: { tool: string, args: object }
 */
app.post("/mcp", async (req, res) => {
  if (!requireApiKey(req, res)) return;

  const { tool, args } = req.body || {};

  if (!tool) return badRequest(res, "Missing tool");
  if (!args || typeof args !== "object") {
    return badRequest(res, "Missing args object");
  }

  try {
    switch (tool) {

      /* =========================
         FETCH
      ========================== */

      case "fetch": {
        if (args.page_id) {
          const page = await notion.pages.retrieve({
            page_id: args.page_id
          });
          return res.json(page);
        }

        if (args.database_id) {
          const db = await notion.databases.retrieve({
            database_id: args.database_id
          });
          return res.json(db);
        }

        return badRequest(res, "fetch requires page_id or database_id");
      }

      /* =========================
         CREATE PAGE
      ========================== */

      case "notion-create-pages": {
        const result = await notion.pages.create(args);
        return res.json(result);
      }

      /* =========================
         UPDATE PAGE
      ========================== */

      case "notion-update-page": {
        const result = await notion.pages.update(args);
        return res.json(result);
      }

      /* =========================
         QUERY DATABASE
      ========================== */

      case "notion-query-data-sources": {
        if (!args.database_id) {
          return badRequest(res, "database_id required");
        }

        const result = await notion.databases.query(args);
        return res.json(result);
      }

      /* =========================
         CREATE DATABASE
      ========================== */

      case "notion-create-database": {
        const result = await notion.databases.create(args);
        return res.json(result);
      }

      /* =========================
         UPDATE DATABASE
      ========================== */

      case "notion-update-data-source": {
        if (!args.database_id) {
          return badRequest(res, "database_id required");
        }

        const { database_id, ...rest } = args;

        const result = await notion.databases.update({
          database_id,
          ...rest
        });

        return res.json(result);
      }

      /* =========================
         MOVE PAGE
      ========================== */

      case "notion-move-pages": {
        if (!args.page_id || !args.parent) {
          return badRequest(res, "page_id and parent required");
        }

        const result = await notion.pages.update({
          page_id: args.page_id,
          parent: args.parent
        });

        return res.json(result);
      }

      /* =========================
         CREATE COMMENT
      ========================== */

      case "notion-create-comment": {
        const result = await notion.comments.create(args);
        return res.json(result);
      }

      /* =========================
         GET USERS
      ========================== */

      case "notion-get-users": {
        if (args.user_id) {
          const result = await notion.users.retrieve({
            user_id: args.user_id
          });
          return res.json(result);
        }

        const result = await notion.users.list({});
        return res.json(result);
      }

      /* =========================
         NOT SUPPORTED TOOLS
      ========================== */

      case "notion-duplicate-page":
      case "notion-get-teams":
        return res.status(501).json({
          error: `${tool} not supported by Notion Public API`
        });

      default:
        return res.status(400).json({
          error: "Unknown tool",
          tool
        });
    }

  } catch (err) {
    console.error("❌ MCP Error:", err.message);
    return res.status(500).json({
      error: err.message
    });
  }
});

/* ================================
   START SERVER
================================ */

app.listen(PORT, () => {
  console.log(`🚀 Notion Companion MCP running on port ${PORT}`);
});
