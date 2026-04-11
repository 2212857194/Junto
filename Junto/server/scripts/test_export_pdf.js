#!/usr/bin/env node
import { PassThrough } from "stream";
import fs from "fs";
import path from "path";

// stub repositories to avoid DB dependencies
import RoomsRepository from "../src/infra/drizzle/repositories/RoomsRepository.js";
import AttendanceRepository from "../src/infra/drizzle/repositories/AttendanceRepository.js";
import WorkspaceMembersRepository from "../src/infra/drizzle/repositories/WorkspaceMembersRepository.js";

// controller
import { exportReport } from "../src/controllers/workspace/workspaceReportsController.js";

// stub data
RoomsRepository.findPastMeetings = async (workspaceId) => [
  {
    room_id: "room-1",
    title: "Planning",
    scheduled_start_time: new Date().toISOString(),
    scheduled_end_time: new Date(Date.now() + 3600 * 1000).toISOString(),
    chat_id: null,
  },
];

AttendanceRepository.findByRoom = async (roomId, opts) => [
  {
    user_id: "user-1",
    user_name: "Alice",
    join_time: new Date().toISOString(),
    total_duration: 3600,
  },
];

WorkspaceMembersRepository.countActiveMembers = async (workspaceId) => 1;

async function run() {
  const req = {
    params: { id: "ws-1", reportType: "attendance" },
    query: { format: "pdf", period: "7days" },
  };

  const outStream = new PassThrough();
  const chunks = [];
  outStream.on("data", (c) => chunks.push(c));

  const res = outStream;
  res.setHeader = (k, v) => {
    /* noop */
  };
  res.status = (code) => ({ json: () => {} });
  res.json = (obj) => {};
  res.send = (b) => {};

  console.log("Requesting PDF export...");
  await exportReport(req, res);

  // wait for stream to finish
  await new Promise((resolve) => outStream.on("end", resolve));

  const pdf = Buffer.concat(chunks);
  if (pdf.slice(0, 5).toString() === "%PDF-") {
    console.log("PDF generated successfully. Size:", pdf.length);
    const outPath = path.resolve("tmp", "test_workspace_report.pdf");
    try {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
    } catch (e) {}
    fs.writeFileSync(outPath, pdf);
    console.log("Wrote sample PDF to", outPath);
    process.exit(0);
  } else {
    console.error("PDF generation failed or output not a PDF");
    process.exit(2);
  }
}

run().catch((err) => {
  console.error("Test failed:", err);
  process.exit(3);
});
