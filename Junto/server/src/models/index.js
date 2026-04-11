import sequelize from "../config/database.js";

// استيراد جميع النماذج
import AiSummary from "./AiSummary.js";
import Room from "./Room.js";
import AuthUser from "./AuthUser.js";
import UserProfile from "./UserProfile.js";
import Workspace from "./Workspace.js";
import Chat from "./Chat.js";
import Message from "./Message.js";
import RoomParticipant from "./RoomParticipant.js";
import RoomRecording from "./RoomRecording.js";
import WorkspaceMember from "./WorkspaceMember.js";
import WorkspaceFile from "./WorkspaceFile.js";
import MediaPolicy from "./MediaPolicy.js";
import AiTranslation from "./AiTranslation.js";
import MeetingTranscript from "./MeetingTranscript.js";
import MeetingActionItem from "./MeetingActionItem.js";
import CalendarIntegration from "./CalendarIntegration.js";
import UserCalendarEvent from "./UserCalendarEvent.js";
import SharedDocument from "./SharedDocument.js";
import ChatbotConversation from "./ChatbotConversation.js";
import ChatbotKnowledge from "./ChatbotKnowledge.js";
import AuditLog from "./AuditLog.js";
import Notification from "./Notification.js";
import Poll from "./Poll.js";
import WaitingRoom from "./WaitingRoom.js";
import SessionFeedback from "./SessionFeedback.js";
import SearchHistory from "./SearchHistory.js";
import Attendance from "./Attendance.js";

// استيراد النماذج الإضافية
import AbuseReport from "./AbuseReport.js";
import AISetting from "./AiSetting.js";
import CalendarReminder from "./CalendarReminder.js";
import CalendarSetting from "./CalendarSetting.js";
import CalendarSyncLog from "./CalendarSyncLog.js";
import ChatbotVKnowledge from "./ChatbotVKnowledge.js";
import DirectMessage from "./DirectMessage.js";
import EmailVerificationToken from "./EmailVerificationToken.js";
import EventParticipant from "./EventParticipant.js";
import FeatureFeedback from "./FeatureFeedback.js";
import FileDownload from "./FileDownload.js";
import FileViewsLog from "./FileViewsLog.js";
import InvitationSession from "./InvitationSession.js";
import LMSCourse from "./LMSCourse.js";
import LMSIntegration from "./LMSIntegration.js";
import LMSStudent from "./LMSStudent.js";
import MediaSession from "./MediaSession.js";
import PollOption from "./PollOption.js";
import PollVote from "./PollVote.js";
import RatingHelpfulVote from "./RatingHelpfulVote.js";
import RealtimeTranslation from "./RealtimeTranslation.js";
import RecurringEventException from "./RecurringEventException.js";
import RecurringEventPattern from "./RecurringEventPattern.js";
import RoomAccessLog from "./RoomAccessLog.js";
import RoomActivityLog from "./RoomActivityLog.js";
import RoomAiSetting from "./RoomAiSetting.js";
import RoomConnection from "./RoomConnection.js";
import RoomGracePeriod from "./RoomGracePeriod.js";
import RoomNote from "./RoomNote.js";
import RoomStateTransition from "./RoomStateTransition.js";
import RoomWhiteboard from "./RoomWhiteboard.js";
import ScheduledReport from "./ScheduledReport.js";
import SignLanguageTranslation from "./SignLanguageTranslation.js";
import SystemAlert from "./SystemAlert.js";
import SystemHealth from "./SystemHealth.js";
import SystemSetting from "./SystemSetting.js";
import TempInvitedUser from "./TempInvitedUser.js";
import TempUserLink from "./TempUserLink.js";
import TwoFASetting from "./TwoFASetting.js";
import UserAiPreference from "./UserAiPreference.js";

// تجميع النماذج في كائن
const models = {
  AiSummary,
  Room,
  AuthUser,
  UserProfile,
  Workspace,
  Chat,
  Message,
  RoomParticipant,
  RoomRecording,
  WorkspaceMember,
  WorkspaceFile,
  MediaPolicy,
  AiTranslation,
  MeetingTranscript,
  MeetingActionItem,
  CalendarIntegration,
  UserCalendarEvent,
  SharedDocument,
  ChatbotConversation,
  ChatbotKnowledge,
  AuditLog,
  Notification,
  Poll,
  WaitingRoom,
  SessionFeedback,
  SearchHistory,
  Attendance,

  // النماذج الإضافية
  AbuseReport,
  AISetting,
  CalendarReminder,
  CalendarSetting,
  CalendarSyncLog,
  ChatbotVKnowledge,
  DirectMessage,
  EmailVerificationToken,
  EventParticipant,
  FeatureFeedback,
  FileDownload,
  FileViewsLog,
  InvitationSession,
  LMSCourse,
  LMSIntegration,
  LMSStudent,
  MediaSession,
  PollOption,
  PollVote,
  RatingHelpfulVote,
  RealtimeTranslation,
  RecurringEventException,
  RecurringEventPattern,
  RoomAccessLog,
  RoomActivityLog,
  RoomAiSetting,
  RoomConnection,
  RoomGracePeriod,
  RoomNote,
  RoomStateTransition,
  RoomWhiteboard,
  ScheduledReport,
  SignLanguageTranslation,
  SystemAlert,
  SystemHealth,
  SystemSetting,
  TempInvitedUser,
  TempUserLink,
  TwoFASetting,
  UserAiPreference,
};

// إعداد العلاقات بين النماذج
Object.values(models).forEach((model) => {
  if (model.associate) {
    model.associate(models);
  }
});

// اختبار الاتصال بقاعدة البيانات
const testConnection = async () => {
  try {
    await sequelize.authenticate();
    console.log("✅ تم الاتصال بنجاح بقاعدة البيانات");
  } catch (error) {
    console.error("❌ فشل الاتصال بقاعدة البيانات:", error);
  }
};

// مزامنة النماذج مع قاعدة البيانات
const syncModels = async (force = false) => {
  try {
    await sequelize.sync({ force });
    console.log(
      `✅ تم مزامنة النماذج ${force ? "(بإعادة إنشاء الجداول)" : ""}`
    );
  } catch (error) {
    console.error("❌ فشل مزامنة النماذج:", error);
  }
};

export {
  sequelize,
  testConnection,
  syncModels,
  AiSummary,
  Room,
  AuthUser,
  UserProfile,
  Workspace,
  Chat,
  Message,
  RoomParticipant,
  RoomRecording,
  WorkspaceMember,
  WorkspaceFile,
  MediaPolicy,
  AiTranslation,
  MeetingTranscript,
  MeetingActionItem,
  CalendarIntegration,
  UserCalendarEvent,
  SharedDocument,
  ChatbotConversation,
  ChatbotKnowledge,
  AuditLog,
  Notification,
  Poll,
  WaitingRoom,
  SessionFeedback,
  SearchHistory,
  Attendance,

  // تصدير النماذج الإضافية
  AbuseReport,
  AISetting,
  CalendarReminder,
  CalendarSetting,
  CalendarSyncLog,
  ChatbotVKnowledge,
  DirectMessage,
  EmailVerificationToken,
  EventParticipant,
  FeatureFeedback,
  FileDownload,
  FileViewsLog,
  InvitationSession,
  LMSCourse,
  LMSIntegration,
  LMSStudent,
  MediaSession,
  PollOption,
  PollVote,
  RatingHelpfulVote,
  RealtimeTranslation,
  RecurringEventException,
  RecurringEventPattern,
  RoomAccessLog,
  RoomActivityLog,
  RoomAiSetting,
  RoomConnection,
  RoomGracePeriod,
  RoomNote,
  RoomStateTransition,
  RoomWhiteboard,
  ScheduledReport,
  SignLanguageTranslation,
  SystemAlert,
  SystemHealth,
  SystemSetting,
  TempInvitedUser,
  TempUserLink,
  TwoFASetting,
  UserAiPreference,
};

export default models;
