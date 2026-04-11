import WorkspaceFilesRepository from "../../infra/drizzle/repositories/WorkspaceFilesRepository.js";
import SharedDocumentsRepository from "../../infra/drizzle/repositories/SharedDocumentsRepository.js";

const WorkspaceFilesService = {
  async calculateStorageUsage(workspaceId = null) {
    try {
      let files = [];
      if (workspaceId) {
        files = await WorkspaceFilesRepository.listByWorkspace(
          workspaceId,
          10000,
        );
      } else {
        // aggregate across all workspaces - use a large single-page fetch (repo supports pagination)
        files = await WorkspaceFilesRepository.findMany({
          page: 1,
          limit: 100000,
        });
      }

      const total = (files || []).reduce(
        (s, f) => s + Number(f.file_size || 0),
        0,
      );

      return { total_bytes: total };
    } catch (err) {
      console.warn("calculateStorageUsage failed:", err);
      return { total_bytes: 0 };
    }
  },
};

export default WorkspaceFilesService;
