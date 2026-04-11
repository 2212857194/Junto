// server/src/middleware/auth/permissionsManager.js
class PermissionsManager {
  // صلاحيات الغرف الشخصية
  static getPersonalRoomParticipantPermissions() {
    return {
      canShareVideo: true,
      canShareAudio: true,
      canShareScreen: true,
      canChat: true,
      canInvite: true,
      canRaiseHand: true,
      canReact: true,
      canRename: false,
      canRemoveParticipants: false,
      canMuteParticipants: false,
      canRecord: false,
      canManageRoom: false,
    };
  }

  static getPersonalRoomGuestPermissions() {
    return {
      canShareVideo: true,
      canShareAudio: true,
      canShareScreen: false,
      canChat: true,
      canInvite: false,
      canRaiseHand: true,
      canReact: true,
      canRename: false,
      canRemoveParticipants: false,
      canMuteParticipants: false,
      canRecord: false,
      canManageRoom: false,
    };
  }

  // صلاحيات مساحات العمل
  static getWorkspaceMemberPermissions(workspaceRole) {
    const basePermissions = {
      canShareVideo: true,
      canShareAudio: true,
      canShareScreen: true,
      canChat: true,
      canInvite: true,
      canRaiseHand: true,
      canReact: true,
      canRename: false,
      canRemoveParticipants: false,
      canMuteParticipants: false,
      canRecord: false,
      canManageRoom: false,
    };

    if (workspaceRole === "admin" || workspaceRole === "owner") {
      return {
        ...basePermissions,
        canRemoveParticipants: true,
        canMuteParticipants: true,
        canRecord: true,
        canManageRoom: true,
      };
    }

    if (workspaceRole === "moderator") {
      return {
        ...basePermissions,
        canRemoveParticipants: true,
        canMuteParticipants: true,
        canRecord: true,
      };
    }

    return basePermissions;
  }

  static getWorkspaceGuestPermissions() {
    return {
      canShareVideo: true,
      canShareAudio: true,
      canShareScreen: false,
      canChat: true,
      canInvite: false,
      canRaiseHand: true,
      canReact: true,
      canRename: false,
      canRemoveParticipants: false,
      canMuteParticipants: false,
      canRecord: false,
      canManageRoom: false,
    };
  }

  // الصلاحيات الأساسية (تبقى كما هي)
  static getHostPermissions() {
    return {
      canShareVideo: true,
      canShareAudio: true,
      canShareScreen: true,
      canChat: true,
      canInvite: true,
      canRaiseHand: true,
      canReact: true,
      canRename: true,
      canRemoveParticipants: true,
      canMuteParticipants: true,
      canRecord: true,
      canManageRoom: true,
      canEndMeeting: true,
    };
  }

  static getCoHostPermissions() {
    return {
      canShareVideo: true,
      canShareAudio: true,
      canShareScreen: true,
      canChat: true,
      canInvite: true,
      canRaiseHand: true,
      canReact: true,
      canRename: false,
      canRemoveParticipants: true,
      canMuteParticipants: true,
      canRecord: true,
      canManageRoom: true,
      canEndMeeting: false,
    };
  }

  static getParticipantPermissions() {
    return {
      canShareVideo: true,
      canShareAudio: true,
      canShareScreen: true,
      canChat: true,
      canInvite: true,
      canRaiseHand: true,
      canReact: true,
      canRename: false,
      canRemoveParticipants: false,
      canMuteParticipants: false,
      canRecord: false,
      canManageRoom: false,
    };
  }

  static getGuestPermissions() {
    return {
      canShareVideo: true,
      canShareAudio: true,
      canShareScreen: false,
      canChat: true,
      canInvite: false,
      canRaiseHand: true,
      canReact: true,
      canRename: false,
      canRemoveParticipants: false,
      canMuteParticipants: false,
      canRecord: false,
      canManageRoom: false,
    };
  }

  static applyRoomConstraints(room, permissions) {
    const constrainedPermissions = { ...permissions };

    // تطبيق قيود الغرفة
    if (!room.enable_screen_sharing) {
      constrainedPermissions.canShareScreen = false;
    }

    if (!room.enable_chat) {
      constrainedPermissions.canChat = false;
    }

    if (!room.enable_recording) {
      constrainedPermissions.canRecord = false;
    }

    return constrainedPermissions;
  }
}

export default PermissionsManager;
