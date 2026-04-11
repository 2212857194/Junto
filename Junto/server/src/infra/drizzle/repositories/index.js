import AiTranslationsRepository from "./AiTranslationsRepository.js";
import AuthUsersRepository from "./AuthUsersRepository.js";
import AdminUsersRepository from "./AdminUsersRepository.js";
import UserProfileRepository from "./UserProfileRepository.js";
import UserSettingsRepository from "./UserSettingsRepository.js";
import UserDevicesRepository from "./UserDevicesRepository.js";
import ChatsRepository from "./ChatsRepository.js";
import MessagesRepository from "./MessagesRepository.js";
import ChatMembersRepository from "./ChatMembersRepository.js";
import RoomsRepository from "./RoomsRepository.js";
import RoomParticipantsRepository from "./RoomParticipantsRepository.js";
import RoomRecordingsRepository from "./RoomRecordingsRepository.js";
import RoomSettingsHistoryRepository from "./RoomSettingsHistoryRepository.js";
import RoomInvitationsRepository from "./RoomInvitationsRepository.js";
import PersonalRoomsRepository from "./PersonalRoomsRepository.js";
import { MediaPoliciesRepository } from "./MediaPoliciesRepository.js";
import { MediaEventsLogRepository } from "./MediaEventsLogRepository.js";
import RoomConnectionsRepository from "./RoomConnectionsRepository.js";
import BreakoutRoomsRepository from "./BreakoutRoomsRepository.js";
import MeetingTranscriptsRepository from "./MeetingTranscriptsRepository.js";
import { MeetingActionItemsRepository } from "./MeetingActionItemsRepository.js";
import MeetingCopilotLogsRepository from "./MeetingCopilotLogsRepository.js";
import AuditLogsRepository from "./AuditLogsRepository.js";
import AiSummariesRepository from "./AiSummariesRepository.js";
import UserCloudTokensRepository from "./UserCloudTokensRepository.js";
import SharedDocumentsRepository from "./SharedDocumentsRepository.js";
import RoomAttendeesRepository from "./RoomAttendeesRepository.js";
import UserCalendarEventsRepository from "./UserCalendarEventsRepository.js";
import WorkspaceCalendarRepository from "./WorkspaceCalendarRepository.js";
import WorkspaceFilesRepository from "./WorkspaceFilesRepository.js";
import WorkspaceFileViewsRepository from "./WorkspaceFileViewsRepository.js";
import WorkspacesRepository from "./WorkspacesRepository.js";
import WorkspaceMembersRepository from "./WorkspaceMembersRepository.js";
import WorkspaceInvitationsRepository from "./WorkspaceInvitationsRepository.js";
import WorkspaceActivityLogRepository from "./WorkspaceActivityLogRepository.js";
import WorkspacePermissionsRepository from "./WorkspacePermissionsRepository.js";
import ChatbotConversationsRepository from "./ChatbotConversationsRepository.js";
import ChatbotKnowledgeRepository from "./ChatbotKnowledgeRepository.js";
import CalendarIntegrationsRepository from "./CalendarIntegrationsRepository.js";
import AuthCredentialsRepository from "./AuthCredentialsRepository.js";

// جداول إضافية من قاعدة البيانات
import AbuseReportsRepository from "./AbuseReportsRepository.js";
import AISettingsRepository from "./AiSettingsRepository.js";
import AttendanceRepository from "./AttendanceRepository.js";
import CalendarRemindersRepository from "./CalendarRemindersRepository.js";
import CalendarSettingsRepository from "./CalendarSettingsRepository.js";
import CalendarSyncLogRepository from "./CalendarSyncLogRepository.js";
import ChatbotVKnowledgeRepository from "./ChatbotVKnowledgeRepository.js";
import DirectMessagesRepository from "./DirectMessagesRepository.js";
import EmailVerificationTokensRepository from "./EmailVerificationTokensRepository.js";
import SocialAccountsRepository from "./SocialAccountsRepository.js";
import SessionsRepository from "./SessionsRepository.js";
import EventParticipantsRepository from "./EventParticipantsRepository.js";
import { FeatureFeedbackRepository } from "./FeatureFeedbackRepository.js";
import FileDownloadsRepository from "./FileDownloadsRepository.js";
import { FileViewsLogRepository } from "./FileViewsLogRepository.js";
import InvitationSessionsRepository from "./InvitationSessionsRepository.js";
import { LMSCoursesRepository } from "./LMSCoursesRepository.js";
import { LMSIntegrationRepository } from "./LMSIntegrationRepository.js";
import { LMSStudentsRepository } from "./LMSStudentsRepository.js";
import { MediaSessionsRepository } from "./MediaSessionsRepository.js";
import NotificationsRepository from "./NotificationsRepository.js";
import PollsRepository from "./PollsRepository.js";
import { PollOptionsRepository } from "./PollOptionsRepository.js";
import { PollVotesRepository } from "./PollVotesRepository.js";
import { RatingHelpfulVotesRepository } from "./RatingHelpfulVotesRepository.js";
import RealtimeTranslationsRepository from "./RealtimeTranslationsRepository.js";
import { RecurringEventExceptionsRepository } from "./RecurringEventExceptionsRepository.js";
import { RecurringEventPatternsRepository } from "./RecurringEventPatternsRepository.js";
import { RoomAccessLogsRepository } from "./RoomAccessLogsRepository.js";
import RoomActivityLogsRepository from "./RoomActivityLogsRepository.js";
import RoomAiSettingsRepository from "./RoomAiSettingsRepository.js";
import { RoomGracePeriodsRepository } from "./RoomGracePeriodsRepository.js";
import RoomNotesRepository from "./RoomNotesRepository.js";
import { RoomStateTransitionsRepository } from "./RoomStateTransitionsRepository.js";
import { RoomWhiteboardsRepository } from "./RoomWhiteboardsRepository.js";
import { ScheduledReportsRepository } from "./ScheduledReportsRepository.js";
import { SearchHistoryRepository } from "./SearchHistoryRepository.js";
import SessionFeedbackRepository from "./SessionFeedbackRepository.js";
import { SignLanguageTranslationsRepository } from "./SignLanguageTranslationsRepository.js";
import { SystemAlertsRepository } from "./SystemAlertsRepository.js";
import { SystemHealthRepository } from "./SystemHealthRepository.js";
import SystemSettingsRepository from "./SystemSettingsRepository.js";
import { TempInvitedUsersRepository } from "./TempInvitedUsersRepository.js";
import { TempUserLinksRepository } from "./TempUserLinksRepository.js";
import { TwoFASettingsRepository } from "./TwoFASettingsRepository.js";
import UserAiPreferencesRepository from "./UserAiPreferencesRepository.js";
import WaitingRoomRepository from "./WaitingRoomRepository.js";
import WorkspaceJoinRequestsRepository from "./WorkspaceJoinRequestsRepository.js";
import WorkspaceStatsRepository from "./WorkspaceStatsRepository.js";

export {
  AiTranslationsRepository,
  AuthUsersRepository,
  AdminUsersRepository,
  UserProfileRepository,
  UserSettingsRepository,
  UserDevicesRepository,
  ChatsRepository,
  MessagesRepository,
  ChatMembersRepository,
  RoomsRepository,
  RoomParticipantsRepository,
  RoomRecordingsRepository,
  RoomSettingsHistoryRepository,
  RoomInvitationsRepository,
  PersonalRoomsRepository,
  MediaPoliciesRepository,
  MediaEventsLogRepository,
  RoomConnectionsRepository,
  BreakoutRoomsRepository,
  MeetingTranscriptsRepository,
  MeetingActionItemsRepository,
  MeetingCopilotLogsRepository,
  AuditLogsRepository,
  AiSummariesRepository,
  UserCloudTokensRepository,
  SharedDocumentsRepository,
  RoomAttendeesRepository,
  UserCalendarEventsRepository,
  WorkspaceCalendarRepository,
  WorkspaceFilesRepository,
  WorkspaceFileViewsRepository,
  WorkspacesRepository,
  WorkspaceMembersRepository,
  WorkspaceInvitationsRepository,
  WorkspaceActivityLogRepository,
  WorkspacePermissionsRepository,
  ChatbotConversationsRepository,
  ChatbotKnowledgeRepository,
  CalendarIntegrationsRepository,
  AuthCredentialsRepository,
  AbuseReportsRepository,
  AISettingsRepository,
  AttendanceRepository,
  CalendarRemindersRepository,
  CalendarSettingsRepository,
  CalendarSyncLogRepository,
  ChatbotVKnowledgeRepository,
  DirectMessagesRepository,
  EmailVerificationTokensRepository,
  SocialAccountsRepository,
  SessionsRepository,
  EventParticipantsRepository,
  FeatureFeedbackRepository,
  FileDownloadsRepository,
  FileViewsLogRepository,
  InvitationSessionsRepository,
  LMSCoursesRepository,
  LMSIntegrationRepository,
  LMSStudentsRepository,
  MediaSessionsRepository,
  NotificationsRepository,
  PollsRepository,
  PollOptionsRepository,
  PollVotesRepository,
  RatingHelpfulVotesRepository,
  RealtimeTranslationsRepository,
  RecurringEventExceptionsRepository,
  RecurringEventPatternsRepository,
  RoomAccessLogsRepository,
  RoomActivityLogsRepository,
  RoomAiSettingsRepository,
  RoomGracePeriodsRepository,
  RoomNotesRepository,
  RoomStateTransitionsRepository,
  RoomWhiteboardsRepository,
  ScheduledReportsRepository,
  SearchHistoryRepository,
  SessionFeedbackRepository,
  SignLanguageTranslationsRepository,
  SystemAlertsRepository,
  SystemHealthRepository,
  SystemSettingsRepository,
  TempInvitedUsersRepository,
  TempUserLinksRepository,
  TwoFASettingsRepository,
  UserAiPreferencesRepository,
  WaitingRoomRepository,
  WorkspaceJoinRequestsRepository,
  WorkspaceStatsRepository,
};

export default {
  AiTranslationsRepository,
  AuthUsersRepository,
  AdminUsersRepository,
  UserProfileRepository,
  UserSettingsRepository,
  UserDevicesRepository,
  ChatsRepository,
  MessagesRepository,
  ChatMembersRepository,
  RoomsRepository,
  RoomParticipantsRepository,
  RoomRecordingsRepository,
  RoomSettingsHistoryRepository,
  RoomInvitationsRepository,
  PersonalRoomsRepository,
  MediaPoliciesRepository,
  MediaEventsLogRepository,
  RoomConnectionsRepository,
  BreakoutRoomsRepository,
  MeetingTranscriptsRepository,
  MeetingActionItemsRepository,
  MeetingCopilotLogsRepository,
  AuditLogsRepository,
  AiSummariesRepository,
  UserCloudTokensRepository,
  SharedDocumentsRepository,
  RoomAttendeesRepository,
  UserCalendarEventsRepository,
  WorkspaceCalendarRepository,
  WorkspaceFilesRepository,
  WorkspaceFileViewsRepository,
  WorkspacesRepository,
  WorkspaceMembersRepository,
  WorkspaceInvitationsRepository,
  WorkspaceActivityLogRepository,
  WorkspacePermissionsRepository,
  ChatbotConversationsRepository,
  ChatbotKnowledgeRepository,
  CalendarIntegrationsRepository,
  AuthCredentialsRepository,

  // التصدير الافتراضي للجداول الإضافية
  AbuseReportsRepository,
  AISettingsRepository,
  AttendanceRepository,
  CalendarRemindersRepository,
  CalendarSettingsRepository,
  CalendarSyncLogRepository,
  ChatbotVKnowledgeRepository,
  DirectMessagesRepository,
  EmailVerificationTokensRepository,
  SocialAccountsRepository,
  SessionsRepository,
  EventParticipantsRepository,
  FeatureFeedbackRepository,
  FileDownloadsRepository,
  FileViewsLogRepository,
  InvitationSessionsRepository,
  LMSCoursesRepository,
  LMSIntegrationRepository,
  LMSStudentsRepository,
  MediaSessionsRepository,
  NotificationsRepository,
  PollsRepository,
  PollOptionsRepository,
  PollVotesRepository,
  RatingHelpfulVotesRepository,
  RealtimeTranslationsRepository,
  RecurringEventExceptionsRepository,
  RecurringEventPatternsRepository,
  RoomAccessLogsRepository,
  RoomActivityLogsRepository,
  RoomAiSettingsRepository,
  RoomGracePeriodsRepository,
  RoomNotesRepository,
  RoomStateTransitionsRepository,
  RoomWhiteboardsRepository,
  ScheduledReportsRepository,
  SearchHistoryRepository,
  SessionFeedbackRepository,
  SignLanguageTranslationsRepository,
  SystemAlertsRepository,
  SystemHealthRepository,
  SystemSettingsRepository,
  TempInvitedUsersRepository,
  TempUserLinksRepository,
  TwoFASettingsRepository,
  UserAiPreferencesRepository,
  WaitingRoomRepository,
  WorkspaceJoinRequestsRepository,
  WorkspaceStatsRepository,
};
