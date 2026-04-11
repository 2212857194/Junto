// server/src/services/searchService.js - CORRECTED
import { getInitials } from "../utils/helpers.js";
import { FuzzySearch } from "../utils/fuzzySearch.js";

class SearchService {
  async performSearch(query, userId) {
    const MAX_RESULTS_PER_CATEGORY = 5;
    const trimmedQuery = query.trim().toLowerCase();

    if (!trimmedQuery || trimmedQuery.length < 1) {
      return [];
    }

    try {
      console.log(`🔍 Searching for: "${trimmedQuery}"`);

      // Quick sanity check via WorkspacesRepository
      const {
        WorkspacesRepository,
        WorkspaceMembersRepository,
        RoomsRepository,
      } = await import("../infra/drizzle/repositories/index.js");

      // Helper: get accessible workspace IDs for the current user
      const getAccessibleWorkspaceIds = async (userId) => {
        // public workspaces
        const active = await WorkspacesRepository.listActiveWorkspaces(1000);
        const publicIds = (active || [])
          .filter((w) => w.access_mode === "public" && w.is_active)
          .map((w) => w.workspace_id);

        if (!userId) return publicIds;

        const memberRows =
          await WorkspaceMembersRepository.findByUserId(userId);
        const memberIds = (memberRows || []).map((r) => r.workspace_id);

        const ids = Array.from(new Set([...publicIds, ...memberIds]));
        return ids;
      };

      // 1. Workspaces: gather candidates from public workspaces + member workspaces using repositories
      const workspacesPromise = (async () => {
        try {
          const charsPattern = trimmedQuery.split("").join("%");

          const accessibleIds = await getAccessibleWorkspaceIds(userId);

          if (accessibleIds.length === 0) return [];

          const active = await WorkspacesRepository.listActiveWorkspaces(1000);
          const candidates = (active || []).filter(
            (w) =>
              accessibleIds.includes(w.workspace_id) &&
              (w.name || "").toLowerCase().includes(trimmedQuery),
          );

          // Rank using fuzzy scoring
          const ranked = candidates
            .map((item) => ({
              score: FuzzySearch.getMatchScore(trimmedQuery, item.name || ""),
              item,
            }))
            .filter((r) => r.score > 0)
            .sort((a, b) => b.score - a.score)
            .slice(0, MAX_RESULTS_PER_CATEGORY)
            .map((r) => r.item);

          return ranked.map((item) => ({
            type: "workspace",
            title: item.name,
            subtitle: `Workspace • ${item.access_mode || "private"}`,
            url: `/user-dashboard/workspace/${item.workspace_id}`,
            icon: "fas fa-folder",
            id: item.workspace_id,
            createdAt: item.created_at,
          }));
        } catch (err) {
          console.error("Workspaces search exception:", err.message);
          return [];
        }
      })();

      // 2. Rooms: include public rooms and rooms created by the user (privacy preserved) via RoomsRepository
      const roomsPromise = (async () => {
        try {
          const charsPattern = trimmedQuery.split("").join("%");

          // public rooms matching title
          let candidates =
            (await RoomsRepository.searchByTitle(trimmedQuery)) || [];
          candidates = candidates.filter((r) => r.is_public && r.is_active);

          // include rooms the user created (private rooms they own)
          if (userId) {
            const myRooms = await RoomsRepository.findByCreator(userId);
            (myRooms || []).forEach((r) => {
              if (!candidates.find((c) => c.room_id === r.room_id))
                candidates.push(r);
            });
          }

          // Rank using fuzzy scoring on title/slug
          const ranked = candidates
            .map((item) => ({
              score:
                FuzzySearch.getMatchScore(trimmedQuery, item.title || "") +
                FuzzySearch.getMatchScore(trimmedQuery, item.slug || ""),
              item,
            }))
            .filter((r) => r.score > 0)
            .sort((a, b) => b.score - a.score)
            .slice(0, MAX_RESULTS_PER_CATEGORY)
            .map((r) => r.item);

          return ranked.map((item) => ({
            type: "meeting",
            title:
              item.title ||
              `Meeting ${item.slug?.substring(0, 8) || "Unknown"}`,
            subtitle:
              item.room_type === "scheduled" && item.start_time
                ? `Scheduled: ${new Date(item.start_time).toLocaleDateString()}`
                : "Instant Meeting",
            url: `/room/${item.slug || item.room_id}`,
            icon: "fas fa-video",
            id: item.room_id,
          }));
        } catch (err) {
          console.error("Exception in rooms search:", err.message);
          return [];
        }
      })();

      // 3. Users - with scoring using UserProfileRepository
      const usersPromise = (async () => {
        try {
          const UserProfileRepository = (
            await import("../infra/drizzle/repositories/index.js")
          ).UserProfileRepository;

          const candidates =
            (await UserProfileRepository.findMany({ page: 1, limit: 500 })) ||
            [];

          const filtered = candidates.filter(
            (item) =>
              item.user_id !== userId &&
              ((item.full_name || "").toLowerCase().includes(trimmedQuery) ||
                (item.email || "").toLowerCase().includes(trimmedQuery)),
          );

          const ranked = filtered
            .map((item) => ({
              score:
                FuzzySearch.getMatchScore(trimmedQuery, item.full_name || "") +
                FuzzySearch.getMatchScore(trimmedQuery, item.email || ""),
              item,
            }))
            .filter((r) => r.score > 0)
            .sort((a, b) => b.score - a.score)
            .slice(0, MAX_RESULTS_PER_CATEGORY)
            .map((r) => r.item);

          return ranked.map((item) => {
            const user1Id = userId;
            const user2Id = item.user_id;
            const ids = [user1Id, user2Id].sort();
            const chatIdentifier = `DM_${ids[0]}_${ids[1]}`;

            return {
              type: "user",
              title: item.full_name || item.email,
              subtitle: item.job_title || "User",
              url: `/user-dashboard/chat/dm/${chatIdentifier}`,
              avatar: item.avatar_url,
              icon: null,
              initials: getInitials(item.full_name || item.email),
              id: item.user_id,
              score: FuzzySearch.getMatchScore(
                trimmedQuery,
                item.full_name || item.email,
              ),
            };
          });
        } catch (err) {
          console.error("Users search exception:", err.message);
          return [];
        }
      })();

      // 4. البحث في Settings (الكلمات المفتاحية)
      const settingsKeywords = [
        "settings",
        "إعدادات",
        "profile",
        "ملف",
        "preferences",
        "اعدادات",
        "setting",
        "الإعدادات",
        "الاعدادات",
      ];

      let settingsResults = [];
      if (settingsKeywords.some((keyword) => trimmedQuery.includes(keyword))) {
        settingsResults = [
          {
            type: "settings",
            title: "User Settings",
            subtitle: "Update your profile and preferences",
            url: "/user-dashboard/settings",
            icon: "fas fa-cog",
            id: "settings",
            score: 800,
          },
        ];
      }

      // 5. Files: only from accessible workspaces (public or where user is a member)
      const filesPromise = (async () => {
        try {
          const accessIds = await getAccessibleWorkspaceIds(userId);
          if (!accessIds || accessIds.length === 0) return [];

          const WorkspaceFilesRepository = (
            await import("../infra/drizzle/repositories/index.js")
          ).WorkspaceFilesRepository;

          let candidates = [];
          // collect files from each workspace (limit per workspace)
          await Promise.all(
            accessIds.slice(0, 25).map(async (wid) => {
              const files = await WorkspaceFilesRepository.listByWorkspace(
                wid,
                100,
              );
              (files || [])
                .filter((f) =>
                  (f.file_name || "").toLowerCase().includes(trimmedQuery),
                )
                .forEach((f) => candidates.push(f));
            }),
          );

          const ranked = (candidates || [])
            .map((item) => ({
              score: FuzzySearch.getMatchScore(
                trimmedQuery,
                item.file_name || "",
              ),
              item,
            }))
            .filter((r) => r.score > 0)
            .sort((a, b) => b.score - a.score)
            .slice(0, MAX_RESULTS_PER_CATEGORY)
            .map((r) => r.item);

          return ranked.map((item) => ({
            type: "file",
            title: item.file_name,
            subtitle: `File • ${item.file_type || "Unknown"}`,
            url: `/api/v1/workspaces/files/${item.file_id}/download`,
            icon: this.getFileIcon(item.file_type),
            id: item.file_id,
          }));
        } catch (err) {
          console.error("Files search exception:", err.message);
          return [];
        }
      })();

      // تنفيذ جميع الوعود
      const results = await Promise.allSettled([
        workspacesPromise,
        roomsPromise,
        usersPromise,
        filesPromise,
      ]);

      // معالجة النتائج
      const [workspaces, meetings, users, files] = results.map(
        (result, index) => {
          if (result.status === "fulfilled") {
            return result.value;
          } else {
            console.error(`Promise ${index} rejected:`, result.reason);
            return [];
          }
        },
      );

      // تجميع النتائج مع تصفية الفئات الفارغة
      const consolidatedResults = [
        { category: "Settings", items: settingsResults },
        { category: "Workspaces", items: workspaces },
        { category: "Meetings", items: meetings },
        { category: "People", items: users },
        { category: "Files", items: files },
      ].filter((category) => category.items && category.items.length > 0);

      // Sort each category by score descending (score may be undefined => treat as 0)
      consolidatedResults.forEach((cat) => {
        cat.items = (cat.items || []).sort(
          (a, b) => (b.score || 0) - (a.score || 0),
        );
      });

      console.log(`✅ Total results: ${consolidatedResults.length} categories`);

      // Persist search history per user if authenticated
      try {
        const totalResultsCount = consolidatedResults.reduce(
          (acc, c) => acc + (Array.isArray(c.items) ? c.items.length : 0),
          0,
        );

        if (userId) {
          const SearchHistoryService = (
            await import("../services/searchHistoryService.js")
          ).default;
          // fire-and-forget but await to ensure persistence before returning
          await SearchHistoryService.saveSearch(
            userId,
            query,
            totalResultsCount,
          );
        }
      } catch (saveErr) {
        console.error(
          "Failed to persist search history:",
          saveErr?.message || saveErr,
        );
      }

      return consolidatedResults;
    } catch (error) {
      console.error("❌ Search service error:", error);
      return [];
    }
  }

  getFileIcon(fileType) {
    if (!fileType) return "fas fa-file";

    const type = fileType.toLowerCase();
    if (type.includes("pdf")) return "fas fa-file-pdf";
    if (type.includes("doc")) return "fas fa-file-word";
    if (type.includes("xls") || type.includes("csv"))
      return "fas fa-file-excel";
    if (type.includes("ppt")) return "fas fa-file-powerpoint";
    if (type.includes("image") || /\.(jpg|jpeg|png|gif|svg)$/i.test(type))
      return "fas fa-file-image";
    if (type.includes("video") || /\.(mp4|avi|mov|wmv)$/i.test(type))
      return "fas fa-file-video";
    if (type.includes("audio") || /\.(mp3|wav|ogg)$/i.test(type))
      return "fas fa-file-audio";
    if (type.includes("zip") || type.includes("rar") || type.includes("tar"))
      return "fas fa-file-archive";
    return "fas fa-file";
  }
}

export default new SearchService();
