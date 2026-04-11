import AuthUsersRepository from "../../infra/drizzle/repositories/AuthUsersRepository.js";
import RoomsRepository from "../../infra/drizzle/repositories/RoomsRepository.js";
import WorkspacesRepository from "../../infra/drizzle/repositories/WorkspacesRepository.js";
import WorkspaceFilesService from "../../services/workspace/workspaceFilesService.js";
import AuditLogsRepository from "../../infra/drizzle/repositories/AuditLogsRepository.js";
import puppeteer from "puppeteer";

function toCSV(rows, headers) {
  const lines = [];
  lines.push(headers.join(","));
  for (const r of rows) {
    const line = headers.map((h) => {
      const v =
        r[h] === null || typeof r[h] === "undefined" ? "" : String(r[h]);
      // escape quotes
      return `"${v.replace(/"/g, '""')}"`;
    });
    lines.push(line.join(","));
  }
  return lines.join("\n");
}

class AnalyticsController {
  async summary(req, res) {
    try {
      const usersTotal = await AuthUsersRepository.countWithFilters({});
      const roomsTotal = await RoomsRepository.countAll();
      const workspaces = await WorkspacesRepository.listActiveWorkspaces(1000);
      const workspaceCount = (workspaces || []).length;
      return res.json({
        success: true,
        data: { usersTotal, roomsTotal, workspaceCount },
      });
    } catch (err) {
      console.error("analytics summary error:", err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  async exportReport(req, res) {
    try {
      const { type } = req.query || {};
      const { start_date, end_date, format = "csv" } = req.query || {};

      const start = start_date ? new Date(start_date) : null;
      const end = end_date ? new Date(end_date) : null;

      if (!type)
        return res
          .status(400)
          .json({ success: false, message: "type is required" });

      if (type === "users") {
        // fetch users (basic) and filter by created_at if provided
        const users = await AuthUsersRepository.findMany({
          page: 1,
          limit: 5000,
        });
        const filtered = (users || []).filter((u) => {
          if (start && new Date(u.created_at) < start) return false;
          if (end && new Date(u.created_at) > end) return false;
          return true;
        });
        const headers = ["id", "email", "name", "role", "created_at"];
        const rows = filtered.map((u) => ({
          id: u.id,
          email: u.email,
          name: u.name || "",
          role: u.role || "",
          created_at: u.created_at,
        }));
        // Support PDF generation in addition to CSV
        if (String(format).toLowerCase() === "pdf") {
          try {
            const html = `
              <html>
                <head>
                  <meta charset="utf-8" />
                  <style>
                    body { font-family: Arial, Helvetica, sans-serif; font-size:12px }
                    table { border-collapse: collapse; width: 100%; }
                    th, td { border: 1px solid #ddd; padding: 8px; }
                    th { background: #f4f4f4; }
                  </style>
                </head>
                <body>
                  <h2>Users Export</h2>
                  <table>
                    <thead>
                      <tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr>
                    </thead>
                    <tbody>
                      ${rows
                        .map(
                          (r) =>
                            `<tr>${headers
                              .map((h) => `<td>${String(r[h] || "")}</td>`)
                              .join("")}</tr>`,
                        )
                        .join("")}
                    </tbody>
                  </table>
                </body>
              </html>
            `;

            const browser = await puppeteer.launch({
              args: ["--no-sandbox", "--disable-setuid-sandbox"],
            });
            const page = await browser.newPage();
            await page.setContent(html, { waitUntil: "networkidle0" });
            const pdfBuffer = await page.pdf({
              format: "A4",
              printBackground: true,
            });
            await browser.close();

            res.setHeader("Content-Type", "application/pdf");
            res.setHeader(
              "Content-Disposition",
              `attachment; filename=users_export_${Date.now()}.pdf`,
            );
            return res.send(pdfBuffer);
          } catch (pdfErr) {
            console.warn(
              "PDF export failed for users, falling back to CSV:",
              pdfErr?.message || pdfErr,
            );
            // fallthrough to CSV fallback
          }
        }

        const csv = toCSV(rows, headers);
        res.setHeader("Content-Type", "text/csv");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename=users_export_${Date.now()}.csv`,
        );
        return res.send(csv);
      }

      if (type === "rooms") {
        const rooms = await RoomsRepository.findPastMeetings();
        const filtered = (rooms || []).filter((r) => {
          if (start && new Date(r.scheduled_start_time) < start) return false;
          if (end && new Date(r.scheduled_start_time) > end) return false;
          return true;
        });
        const headers = [
          "room_id",
          "title",
          "room_type",
          "workspace_id",
          "scheduled_start_time",
          "scheduled_end_time",
          "created_by",
        ];
        const rows = filtered.map((r) => ({
          room_id: r.room_id,
          title: r.title || "",
          room_type: r.room_type,
          workspace_id: r.workspace_id || "",
          scheduled_start_time: r.scheduled_start_time,
          scheduled_end_time: r.scheduled_end_time,
          created_by: r.created_by,
        }));
        // Support PDF generation
        if (String(format).toLowerCase() === "pdf") {
          try {
            const html = `
              <html>
                <head>
                  <meta charset="utf-8" />
                  <style>
                    body { font-family: Arial, Helvetica, sans-serif; font-size:12px }
                    table { border-collapse: collapse; width: 100%; }
                    th, td { border: 1px solid #ddd; padding: 8px; }
                    th { background: #f4f4f4; }
                  </style>
                </head>
                <body>
                  <h2>Rooms Export</h2>
                  <table>
                    <thead>
                      <tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr>
                    </thead>
                    <tbody>
                      ${rows
                        .map(
                          (r) =>
                            `<tr>${headers
                              .map((h) => `<td>${String(r[h] || "")}</td>`)
                              .join("")}</tr>`,
                        )
                        .join("")}
                    </tbody>
                  </table>
                </body>
              </html>
            `;

            const browser = await puppeteer.launch({
              args: ["--no-sandbox", "--disable-setuid-sandbox"],
            });
            const page = await browser.newPage();
            await page.setContent(html, { waitUntil: "networkidle0" });
            const pdfBuffer = await page.pdf({
              format: "A4",
              printBackground: true,
            });
            await browser.close();

            res.setHeader("Content-Type", "application/pdf");
            res.setHeader(
              "Content-Disposition",
              `attachment; filename=rooms_export_${Date.now()}.pdf`,
            );
            return res.send(pdfBuffer);
          } catch (pdfErr) {
            console.warn(
              "PDF export failed for rooms, falling back to CSV:",
              pdfErr?.message || pdfErr,
            );
            // fallthrough to CSV fallback
          }
        }

        const csv = toCSV(rows, headers);
        res.setHeader("Content-Type", "text/csv");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename=rooms_export_${Date.now()}.csv`,
        );
        return res.send(csv);
      }

      if (type === "storage") {
        const { workspace_id } = req.query || {};
        if (!workspace_id)
          return res.status(400).json({
            success: false,
            message: "workspace_id required for storage report",
          });
        const usage =
          await WorkspaceFilesService.calculateStorageUsage(workspace_id);
        return res.json({ success: true, data: usage });
      }

      return res
        .status(400)
        .json({ success: false, message: "unsupported report type" });
    } catch (err) {
      console.error("exportReport error:", err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }
}

export default new AnalyticsController();
