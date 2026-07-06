#!/usr/bin/env node
/**
 * One-shot migration: server hardcoded error strings -> i18n keys.
 * Run from repo root: node shared/scripts/migrate-server-i18n.mjs
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');
const i18nRoot = join(repoRoot, 'shared/src/i18n');
const serverRoot = join(repoRoot, 'server/src');

// string -> { key, domain }  (domain = filename without .ts)
const MAPPING = {
  // common
  'Not found': { key: 'common.notFound', domain: 'common' },
  'No permission': { key: 'common.noPermission', domain: 'common' },
  'Trip not found': { key: 'common.tripNotFound', domain: 'common' },
  'Forbidden': { key: 'common.forbidden', domain: 'common' },
  'Title is required': { key: 'common.titleRequired', domain: 'common' },
  'Name is required': { key: 'common.nameRequired', domain: 'common' },
  'Access token required': { key: 'common.accessTokenRequired', domain: 'common' },
  'Invalid or expired token': { key: 'common.invalidOrExpiredToken', domain: 'common' },
  'Authentication required': { key: 'common.authenticationRequired', domain: 'common' },
  'Service unavailable': { key: 'common.serviceUnavailable', domain: 'common' },
  'Too many attempts. Please try again later.': { key: 'common.tooManyAttempts', domain: 'common' },
  'Too many requests. Please slow down.': { key: 'common.tooManyRequests', domain: 'common' },
  'Too many requests. Please try again later.': { key: 'common.tooManyRequestsLater', domain: 'common' },
  'Internal server error': { key: 'common.internalServerError', domain: 'common' },
  'Trip ID required': { key: 'common.tripIdRequired', domain: 'common' },
  'Day not found': { key: 'common.dayNotFound', domain: 'common' },
  'Place not found': { key: 'common.placeNotFound', domain: 'common' },
  'Assignment not found': { key: 'common.assignmentNotFound', domain: 'common' },
  'Target day not found': { key: 'common.targetDayNotFound', domain: 'common' },
  'user_ids must be an array': { key: 'common.userIdsMustBeArray', domain: 'common' },
  'orderedIds must be an array': { key: 'common.orderedIdsMustBeArray', domain: 'common' },
  'orderedIds must be an array of numbers': { key: 'common.orderedIdsMustBeArrayOfNumbers', domain: 'common' },
  'No image uploaded': { key: 'common.noImageUploaded', domain: 'common' },
  'No files uploaded': { key: 'common.noFilesUploaded', domain: 'common' },
  'No file uploaded': { key: 'common.noFileUploaded', domain: 'common' },
  'no file uploaded': { key: 'common.noFileUploaded', domain: 'common' },
  'No video uploaded': { key: 'common.noVideoUploaded', domain: 'common' },
  'Uploads are disabled in demo mode. Self-host TREK for full functionality.': { key: 'common.demoUploadsDisabled', domain: 'common' },
  'Only the trip owner can do this': { key: 'common.onlyTripOwner', domain: 'common' },
  'Object body required': { key: 'common.objectBodyRequired', domain: 'common' },
  'enabled must be a boolean': { key: 'common.enabledMustBeBoolean', domain: 'common' },
  'permissions object required': { key: 'common.permissionsObjectRequired', domain: 'common' },
  'Key is required': { key: 'common.keyRequired', domain: 'common' },
  'Settings object is required': { key: 'common.settingsObjectRequired', domain: 'common' },
  'Error saving settings': { key: 'common.errorSavingSettings', domain: 'common' },
  'Not allowed': { key: 'common.notAllowed', domain: 'common' },
  'Not allowed or duplicate': { key: 'common.notAllowedOrDuplicate', domain: 'common' },
  'Not found or not allowed': { key: 'common.notFoundOrNotAllowed', domain: 'common' },
  'user_id required': { key: 'common.userIdRequired', domain: 'common' },
  'trip_id required': { key: 'common.tripIdRequiredBody', domain: 'common' },
  'provider and asset_id required': { key: 'common.providerAndAssetIdRequired', domain: 'common' },
  'Input is required': { key: 'common.inputRequired', domain: 'common' },
  'Input too long (max 200 chars)': { key: 'common.inputTooLong', domain: 'common' },
  'Invalid URL': { key: 'common.invalidUrl', domain: 'common' },
  'Only HTTP and HTTPS URLs are allowed': { key: 'common.onlyHttpHttpsAllowed', domain: 'common' },
  'Requests to loopback and link-local addresses are not allowed': { key: 'common.loopbackNotAllowed', domain: 'common' },
  'Invalid photo ID': { key: 'common.invalidPhotoId', domain: 'common' },
  'Invalid id': { key: 'common.invalidId', domain: 'common' },
  'Invalid mode': { key: 'common.invalidMode', domain: 'common' },
  'Invalid visibility': { key: 'common.invalidVisibility', domain: 'common' },
  'Invalid filename': { key: 'common.invalidFilename', domain: 'common' },
  'Invalid base URL': { key: 'common.invalidBaseUrl', domain: 'common' },
  'Invalid callback format': { key: 'common.invalidCallbackFormat', domain: 'common' },
  'Invalid asset ID': { key: 'common.invalidAssetId', domain: 'common' },
  'Invalid or expired link': { key: 'common.invalidOrExpiredLink', domain: 'common' },
  'Invalid or expired session': { key: 'common.invalidOrExpiredSession', domain: 'common' },
  'Invalid or expired code': { key: 'common.invalidOrExpiredCode', domain: 'common' },
  'Invalid or expired invite link': { key: 'common.invalidOrExpiredInviteLink', domain: 'common' },
  'Not configured': { key: 'common.notConfigured', domain: 'common' },
  'Admin access required': { key: 'auth.adminAccessRequired', domain: 'auth' },
  'Admin only': { key: 'auth.adminAccessRequired', domain: 'auth' },
  'User not found': { key: 'auth.userNotFound', domain: 'auth' },
  'Incorrect password': { key: 'auth.incorrectPassword', domain: 'auth' },
  'Cookie session required for this endpoint': { key: 'auth.cookieSessionRequired', domain: 'auth' },
  'Could not generate QR code': { key: 'auth.qrCodeGenerationFailed', domain: 'auth' },
  'Passkey login is disabled': { key: 'auth.passkeyLoginDisabled', domain: 'auth' },
  'Passkey login is not enabled': { key: 'auth.passkeyLoginDisabled', domain: 'auth' },
  'Passkey login is not configured for this server.': { key: 'auth.passkeyLoginNotConfigured', domain: 'auth' },
  'Passkey not found': { key: 'auth.passkeyNotFound', domain: 'auth' },
  'Could not register this passkey.': { key: 'auth.passkeyRegistrationFailed', domain: 'auth' },
  'This passkey is already registered.': { key: 'auth.passkeyAlreadyRegistered', domain: 'auth' },
  'Invalid registration response': { key: 'auth.invalidRegistrationResponse', domain: 'auth' },
  'Registration challenge expired. Please try again.': { key: 'auth.registrationChallengeExpired', domain: 'auth' },
  'Two-factor authentication is required. Complete setup in Settings.': { key: 'auth.mfaRequiredForAll', domain: 'auth' },
  'Secure your own account with two-factor authentication or a passkey before requiring it for all users.': { key: 'auth.secureOwnAccountBeforeMfaRequired', domain: 'auth' },
  'Session not found': { key: 'auth.sessionNotFound', domain: 'auth' },
  'Code required': { key: 'auth.codeRequired', domain: 'auth' },
  'Code expired': { key: 'auth.codeExpired', domain: 'auth' },
  'Authentication failed': { key: 'auth.authenticationFailed', domain: 'auth' },
  'X-Idempotency-Key exceeds maximum length of 128 characters': { key: 'common.idempotencyKeyTooLong', domain: 'common' },
  'File too large': { key: 'common.fileTooLarge', domain: 'common' },
  'File is too large': { key: 'common.fileTooLarge', domain: 'common' },
  'Provide at least one field to update': { key: 'common.provideOneFieldToUpdate', domain: 'common' },
  'URL is required': { key: 'common.urlRequired', domain: 'common' },
  'URL is not allowed': { key: 'common.urlNotAllowed', domain: 'common' },
  'url must be a string': { key: 'common.urlMustBeString', domain: 'common' },
  'Base URL must be http(s)': { key: 'common.baseUrlMustBeHttp', domain: 'common' },
  'Text required': { key: 'common.textRequired', domain: 'common' },
  'text must be 5000 characters or less': { key: 'common.textMaxLength', domain: 'common' },
  'id is required': { key: 'common.idRequired', domain: 'common' },
  'model is required': { key: 'common.modelRequired', domain: 'common' },
  'ids must be an array of numbers': { key: 'common.idsMustBeArrayOfNumbers', domain: 'common' },
  'items must be a non-empty array': { key: 'common.itemsMustBeNonEmptyArray', domain: 'common' },
  'payers must be an array': { key: 'common.payersMustBeArray', domain: 'common' },
  'positions must be an array': { key: 'common.positionsMustBeArray', domain: 'common' },
  'Latitude and longitude are required': { key: 'common.latLngRequired', domain: 'common' },
  'lat and lng required': { key: 'common.latLngRequired', domain: 'common' },
  'Latitude, longitude, and date are required': { key: 'common.latLngDateRequired', domain: 'common' },
  'End date must be after start date': { key: 'common.endDateAfterStart', domain: 'common' },
  'Emoji is required': { key: 'common.emojiRequired', domain: 'common' },
  'Question is required': { key: 'common.questionRequired', domain: 'common' },
  'Message text is required': { key: 'common.messageTextRequired', domain: 'common' },
  'Tag name is required': { key: 'common.tagNameRequired', domain: 'common' },
  'Place name is required': { key: 'places.nameRequiredServer', domain: 'places' },
  'Guest name is required': { key: 'trips.guestNameRequired', domain: 'trips' },
  'Guest not found': { key: 'trips.guestNotFound', domain: 'trips' },
  'newOwnerId is required': { key: 'trips.newOwnerIdRequired', domain: 'trips' },
  'No permission to create trips': { key: 'trips.noPermissionCreate', domain: 'trips' },
  'No permission to edit this trip': { key: 'trips.noPermissionEdit', domain: 'trips' },
  'No permission to delete this trip': { key: 'trips.noPermissionDelete', domain: 'trips' },
  'No permission to archive/unarchive this trip': { key: 'trips.noPermissionArchive', domain: 'trips' },
  'No permission to change cover image': { key: 'trips.noPermissionChangeCover', domain: 'trips' },
  'No permission to change the cover image': { key: 'trips.noPermissionChangeCover', domain: 'trips' },
  'No permission to manage members': { key: 'trips.noPermissionManageMembers', domain: 'trips' },
  'No permission to remove members': { key: 'trips.noPermissionRemoveMembers', domain: 'trips' },
  'Only the owner can transfer ownership': { key: 'trips.onlyOwnerTransfer', domain: 'trips' },
  'Only the owner can manage guests': { key: 'trips.onlyOwnerManageGuests', domain: 'trips' },
  'Only the owner can invite': { key: 'trips.onlyOwnerInvite', domain: 'trips' },
  'Only the owner can cancel invites': { key: 'trips.onlyOwnerCancelInvites', domain: 'trips' },
  'Only the owner can change member roles': { key: 'trips.onlyOwnerChangeRoles', domain: 'trips' },
  'Only the owner can change sharing': { key: 'trips.onlyOwnerChangeSharing', domain: 'trips' },
  'Only the owner can manage members': { key: 'trips.onlyOwnerManageMembers', domain: 'trips' },
  'Only the owner can remove members': { key: 'trips.onlyOwnerRemoveMembers', domain: 'trips' },
  'Error searching for cover images': { key: 'trips.coverImageSearchError', domain: 'trips' },
  'Could not save the selected cover image': { key: 'trips.coverImageSaveError', domain: 'trips' },
  'Failed to copy trip': { key: 'trips.copyFailed', domain: 'trips' },
  'Trip not found or access denied': { key: 'trips.notFoundOrAccessDenied', domain: 'trips' },
  'Cannot invite yourself': { key: 'trips.cannotInviteSelf', domain: 'trips' },
  'Already a member': { key: 'trips.alreadyMember', domain: 'trips' },
  'Invite already pending': { key: 'trips.inviteAlreadyPending', domain: 'trips' },
  'No pending invite': { key: 'trips.noPendingInvite', domain: 'trips' },
  'Search query is required': { key: 'trips.searchQueryRequired', domain: 'trips' },
  'Unsplash search unavailable': { key: 'trips.unsplashSearchUnavailable', domain: 'trips' },
  'Error searching for image': { key: 'trips.imageSearchError', domain: 'trips' },
  'Settlement not found': { key: 'budget.settlementNotFound', domain: 'budget' },
  'Budget item not found': { key: 'budget.itemNotFound', domain: 'budget' },
  'from_user_id, to_user_id and amount are required': { key: 'budget.settlementFieldsRequired', domain: 'budget' },
  'Reservation not found': { key: 'reservations.notFound', domain: 'reservations' },
  'Accommodation not found': { key: 'reservations.accommodationNotFound', domain: 'reservations' },
  'Feed not found': { key: 'reservations.feedNotFound', domain: 'reservations' },
  'File not found': { key: 'files.notFound', domain: 'files' },
  'File not found in trash': { key: 'files.notFoundInTrash', domain: 'files' },
  'No permission to upload files': { key: 'files.noPermissionUpload', domain: 'files' },
  'No permission to edit files': { key: 'files.noPermissionEdit', domain: 'files' },
  'No permission to delete files': { key: 'files.noPermissionDelete', domain: 'files' },
  'Linked item does not belong to this trip': { key: 'files.linkedItemWrongTrip', domain: 'files' },
  'Bag not found': { key: 'packing.bagNotFound', domain: 'packing' },
  'Template not found': { key: 'admin.templateNotFound', domain: 'admin' },
  'Template not found or empty': { key: 'admin.templateNotFoundOrEmpty', domain: 'admin' },
  'Template name is required': { key: 'admin.templateNameRequired', domain: 'admin' },
  'Category name is required': { key: 'admin.categoryNameRequired', domain: 'admin' },
  'Category not found': { key: 'admin.categoryNotFound', domain: 'admin' },
  'Item name is required': { key: 'admin.itemNameRequired', domain: 'admin' },
  'Item not found': { key: 'admin.itemNotFound', domain: 'admin' },
  'Item not found or not a shared list item': { key: 'admin.itemNotFoundOrNotShared', domain: 'admin' },
  'Invite not found': { key: 'admin.inviteNotFound', domain: 'admin' },
  'Addon not found': { key: 'admin.addonNotFound', domain: 'admin' },
  'Failed to save baseline': { key: 'admin.baselineSaveFailed', domain: 'admin' },
  'Failed to persist new JWT secret to disk': { key: 'admin.jwtSecretPersistFailed', domain: 'admin' },
  'A category is required': { key: 'categories.categoryRequired', domain: 'categories' },
  'Tag not found': { key: 'categories.tagNotFound', domain: 'categories' },
  'Note not found': { key: 'collab.noteNotFound', domain: 'collab' },
  'Message not found': { key: 'collab.messageNotFound', domain: 'collab' },
  'Poll not found': { key: 'collab.pollNotFound', domain: 'collab' },
  'Poll is closed': { key: 'collab.pollClosed', domain: 'collab' },
  'At least 2 options are required': { key: 'collab.minTwoOptionsRequired', domain: 'collab' },
  'Invalid option index': { key: 'collab.invalidOptionIndex', domain: 'collab' },
  'Already responded': { key: 'collab.alreadyResponded', domain: 'collab' },
  'Reply target message not found': { key: 'collab.replyTargetNotFound', domain: 'collab' },
  'You can only delete your own messages': { key: 'collab.deleteOwnMessagesOnly', domain: 'collab' },
  'Journey not found': { key: 'journey.notFound', domain: 'journey' },
  'Entry not found': { key: 'journey.entryNotFound', domain: 'journey' },
  'Photo not found': { key: 'journey.photoNotFound', domain: 'journey' },
  'Photo not found or not allowed': { key: 'journey.photoNotFoundOrNotAllowed', domain: 'journey' },
  'Photo not cached': { key: 'share.photoNotCached', domain: 'share' },
  'journey_photo_id required': { key: 'journey.photoIdRequired', domain: 'journey' },
  'entry_date is required': { key: 'journey.entryDateRequired', domain: 'journey' },
  'Journey addon is not enabled': { key: 'journey.addonNotEnabled', domain: 'journey' },
  'Airport not found': { key: 'airport.notFound', domain: 'airport' },
  'Calendar not found': { key: 'vacay.calendarNotFound', domain: 'vacay' },
  'User not in plan': { key: 'vacay.userNotInPlan', domain: 'vacay' },
  'region required': { key: 'vacay.regionRequired', domain: 'vacay' },
  'Year required': { key: 'vacay.yearRequired', domain: 'vacay' },
  'date required': { key: 'vacay.dateRequired', domain: 'vacay' },
  'Already fused': { key: 'vacay.alreadyFused', domain: 'vacay' },
  'User is already fused with another plan': { key: 'vacay.userAlreadyFused', domain: 'vacay' },
  'Failed to fetch holidays': { key: 'vacay.fetchHolidaysFailed', domain: 'vacay' },
  'Failed to fetch countries': { key: 'vacay.fetchCountriesFailed', domain: 'vacay' },
  'Backup not found': { key: 'backup.notFound', domain: 'backup' },
  'Error creating backup': { key: 'backup.createError', domain: 'backup' },
  'Error loading backups': { key: 'backup.loadError', domain: 'backup' },
  'Error restoring backup': { key: 'backup.restoreError', domain: 'backup' },
  'Could not load backup settings': { key: 'backup.settingsLoadError', domain: 'backup' },
  'Could not save auto-backup settings': { key: 'backup.settingsSaveError', domain: 'backup' },
  'Too many backup requests. Please try again later.': { key: 'backup.tooManyRequests', domain: 'backup' },
  'Backup exceeds the maximum decompressed size.': { key: 'backup.exceedsMaxSize', domain: 'backup' },
  'Invalid backup: travel.db not found': { key: 'backup.invalidNoDb', domain: 'backup' },
  'Uploaded file is not a valid SQLite database': { key: 'backup.invalidNotSqlite', domain: 'backup' },
  'Backup files were restored but the database connection could not be reopened. Restart the server to finish the restore.': { key: 'backup.reopenDbFailed', domain: 'backup' },
  'Immich not configured': { key: 'memories.immichNotConfigured', domain: 'memories' },
  'Not connected to Synology': { key: 'memories.synologyNotConnected', domain: 'memories' },
  'Invalid photo ID format': { key: 'memories.invalidPhotoIdFormat', domain: 'memories' },
  'Credentials error': { key: 'memories.credentialsError', domain: 'memories' },
  'Session error': { key: 'memories.sessionError', domain: 'memories' },
  'Session ID missing': { key: 'memories.sessionIdMissing', domain: 'memories' },
  'Failed to fetch from Immich': { key: 'memories.immichFetchFailed', domain: 'memories' },
  'Could not reach Immich': { key: 'memories.immichUnreachable', domain: 'memories' },
  'Search failed': { key: 'memories.immichSearchFailed', domain: 'memories' },
  'Failed': { key: 'memories.requestFailed', domain: 'memories' },
  'Failed to fetch albums': { key: 'memories.immichFetchAlbumsFailed', domain: 'memories' },
  'Failed to fetch album': { key: 'memories.immichFetchAlbumFailed', domain: 'memories' },
  'Album link not found': { key: 'memories.albumLinkNotFound', domain: 'memories' },
  'Failed to fetch asset': { key: 'memories.fetchAssetFailed', domain: 'memories' },
  'Upstream error': { key: 'memories.upstreamError', domain: 'memories' },
  'Proxy error': { key: 'memories.proxyError', domain: 'memories' },
  'Invalid API key': { key: 'memories.invalidApiKey', domain: 'memories' },
  'URL and API key required': { key: 'memories.urlAndApiKeyRequired', domain: 'memories' },
  'Provider not supported': { key: 'memories.providerNotSupported', domain: 'memories' },
  'No poster available': { key: 'memories.noPosterAvailable', domain: 'memories' },
  'Collections addon is not enabled': { key: 'collection.addonNotEnabled', domain: 'collection' },
  'AirTrail addon is not enabled': { key: 'collection.airtrailAddonNotEnabled', domain: 'collection' },
  'Job not found': { key: 'collection.jobNotFound', domain: 'collection' },
  'Plugins are disabled by server configuration': { key: 'admin.pluginsDisabled', domain: 'admin' },
  'Plugin not found': { key: 'admin.pluginNotFound', domain: 'admin' },
  'Plugin error': { key: 'admin.pluginError', domain: 'admin' },
  'No callback defined': { key: 'admin.noCallbackDefined', domain: 'admin' },
  'Help page unavailable': { key: 'help.unavailable', domain: 'help' },
  'Notification not found': { key: 'notifications.notFound', domain: 'notifications' },
  'Not a boolean notification': { key: 'notifications.notBoolean', domain: 'notifications' },
  'No webhook URL configured': { key: 'notifications.noWebhookConfigured', domain: 'notifications' },
  'No ntfy topic configured': { key: 'notifications.noNtfyTopicConfigured', domain: 'notifications' },
  'SMTP not configured': { key: 'notifications.smtpNotConfigured', domain: 'notifications' },
  'Failed to send webhook': { key: 'notifications.webhookSendFailed', domain: 'notifications' },
  'Failed to send ntfy notification': { key: 'notifications.ntfySendFailed', domain: 'notifications' },
  'Could not resolve ntfy URL — missing topic': { key: 'notifications.ntfyUrlMissingTopic', domain: 'notifications' },
  'MCP is not enabled': { key: 'oauth.mcpNotEnabled', domain: 'oauth' },
  'Internal MCP error': { key: 'oauth.internalMcpError', domain: 'oauth' },
  'Missing mcp-session-id header': { key: 'oauth.missingMcpSessionId', domain: 'oauth' },
  'Session belongs to a different user': { key: 'oauth.sessionDifferentUser', domain: 'oauth' },
  'Session was created with a different OAuth client': { key: 'oauth.sessionDifferentClient', domain: 'oauth' },
  'Session limit reached. Close an existing session before opening a new one.': { key: 'oauth.sessionLimitReached', domain: 'oauth' },
  'Insufficient OAuth scope to access this resource': { key: 'oauth.insufficientScope', domain: 'oauth' },
  'Client not found': { key: 'oauth.clientNotFound', domain: 'oauth' },
  'Public clients do not use a client secret': { key: 'oauth.publicClientNoSecret', domain: 'oauth' },
  'Name must be 100 characters or less': { key: 'oauth.nameMaxLength', domain: 'oauth' },
  'At least one redirect URI is required': { key: 'oauth.redirectUriRequired', domain: 'oauth' },
  'Maximum 10 redirect URIs per client': { key: 'oauth.maxRedirectUris', domain: 'oauth' },
  'At least one scope is required': { key: 'oauth.scopeRequired', domain: 'oauth' },
  'Maximum of 10 OAuth clients per user': { key: 'oauth.maxClientsPerUser', domain: 'oauth' },
  'SSO login is disabled.': { key: 'oauth.ssoLoginDisabled', domain: 'oauth' },
  'OIDC not configured': { key: 'oauth.oidcNotConfigured', domain: 'oauth' },
  'OIDC issuer must use HTTPS in production': { key: 'oauth.oidcIssuerHttpsRequired', domain: 'oauth' },
  'APP_URL is not configured. OIDC cannot be used.': { key: 'oauth.appUrlNotConfigured', domain: 'oauth' },
  'OIDC login failed': { key: 'oauth.oidcLoginFailed', domain: 'oauth' },
  'KItinerary extractor is not available on this server': { key: 'reservations.kitineraryUnavailable', domain: 'reservations' },
  'No import types selected': { key: 'places.noImportTypesSelected', domain: 'places' },
  'No matching places found in GPX file': { key: 'places.noMatchingGpxPlaces', domain: 'places' },
  'No valid Placemarks found in map file': { key: 'places.noValidPlacemarks', domain: 'places' },
  'No places with coordinates found in list': { key: 'places.noPlacesWithCoordinates', domain: 'places' },
  'List is empty or could not be read': { key: 'places.listEmptyOrUnreadable', domain: 'places' },
  'Could not extract list ID from URL. Please use a shared Google Maps list link.': { key: 'places.googleListIdExtractFailed', domain: 'places' },
  'Could not extract folder ID from URL. Please use a shared Naver Maps list link.': { key: 'places.naverListIdExtractFailed', domain: 'places' },
  'Invalid list data received from Google Maps': { key: 'places.invalidGoogleListData', domain: 'places' },
  'Invalid list data received from Naver Maps': { key: 'places.invalidNaverListData', domain: 'places' },
  'That link points to a single place, not a list. To add it, paste the link into the place search box instead of using the list import.': { key: 'places.singlePlaceNotList', domain: 'places' },
  'place_id, start_day_id, and end_day_id are required': { key: 'places.splitFieldsRequired', domain: 'places' },
  'A valid bbox (south, west, north, east) is required': { key: 'map.bboxRequired', domain: 'map' },
  'Invalid locationBias: lat and lng must be finite numbers': { key: 'map.invalidLocationBiasLatLng', domain: 'map' },
  'Invalid locationBias: low and high must have finite lat and lng': { key: 'map.invalidLocationBiasBounds', domain: 'map' },
  'name and country_code are required': { key: 'atlas.fieldsRequired', domain: 'atlas' },
  'AI parsing is not configured': { key: 'settings.aiParsingNotConfigured', domain: 'settings' },
  'NOTICE_NOT_FOUND': { key: 'system_notice.notFound', domain: 'system_notice' },
  'not_found': { key: 'common.notFound', domain: 'common' },
  'server_error': { key: 'common.serverError', domain: 'common' },
  'too_many_requests': { key: 'common.tooManyRequests', domain: 'common' },
  'registration_disabled': { key: 'auth.registrationDisabled', domain: 'auth' },
  'email_not_verified': { key: 'auth.emailNotVerified', domain: 'auth' },
  'No items to save': { key: 'todo.noItemsToSave', domain: 'todo' },
  'No matching key': { key: 'oauth.noMatchingKey', domain: 'oauth' },
};

// Template literal patterns -> key (for partial dynamic strings)
const TEMPLATE_MAPPING = [
  { pattern: /\$\{field\} must be \$\{max\} characters or less/g, key: 'common.fieldMaxLength' },
  { pattern: /Could not resolve hostname \(\$\{code\}\)/g, key: 'common.hostnameResolveFailed' },
  { pattern: /Invalid Immich URL: \$\{ssrf\.error\}/g, key: 'memories.invalidImmichUrl' },
  { pattern: /HTTP \$\{resp\.status\}/g, key: 'common.httpStatus' },
  { pattern: /Invalid redirect URI: \$\{uri\}/g, key: 'oauth.invalidRedirectUri' },
  { pattern: /Redirect URI must use HTTPS \(localhost exempt\): \$\{uri\}/g, key: 'oauth.redirectUriHttpsRequired' },
  { pattern: /Invalid scopes: \$\{invalid\.join\(', '\)\}/g, key: 'oauth.invalidScopes' },
  { pattern: /Local LLM server error \(\$\{res\.status\}\)/g, key: 'settings.localLlmServerError' },
  { pattern: /Could not reach local LLM server at \$\{root\}/g, key: 'settings.localLlmUnreachable' },
  { pattern: /Pull failed \(\$\{res\.status\}\)/g, key: 'settings.pullFailed' },
  { pattern: /Unknown action: \$\{callback\.action\}/g, key: 'admin.unknownCallbackAction' },
  { pattern: /Unknown provider: \$\{photo\.provider\}/g, key: 'memories.unknownProvider' },
  { pattern: /Failed to import \$\{label\} Maps list\. Make sure the list is shared publicly\./g, key: 'places.importListFailed' },
  { pattern: /Unsupported file type: \$\{f\.originalname\}\. Accepted: EML, PDF, PKPass, HTML, TXT/g, key: 'files.unsupportedFileType' },
  { pattern: /Uploaded database failed integrity check: \$\{integrityResult\.integrity_check\}/g, key: 'backup.integrityCheckFailed' },
  { pattern: /Uploaded database is missing required table: \$\{table\}\. This does not appear to be a TREK backup\./g, key: 'backup.missingRequiredTable' },
  { pattern: /Could not resolve airport code "\$\{e\.code\}"\. Use search_airports to find a valid IATA code, or supply lat\/lng directly\./g, key: 'transport.airportCodeUnresolved' },
  { pattern: /Endpoint "\$\{e\.name\}" is missing coordinates\. For flights set "code" to the IATA airport code; for other transport types supply lat\/lng\./g, key: 'transport.endpointMissingCoordinates' },
];

// Additional keys with English values (for template keys and any not in MAPPING values)
const EXTRA_KEYS = {
  common: {
    'common.fieldMaxLength': '{field} must be {max} characters or less',
    'common.hostnameResolveFailed': 'Could not resolve hostname ({code})',
    'common.httpStatus': 'HTTP {status}',
    'common.serverError': 'Server error',
    'common.badRequest': 'Bad request',
  },
  memories: {
    'memories.invalidImmichUrl': 'Invalid Immich URL: {detail}',
  },
  oauth: {
    'oauth.invalidRedirectUri': 'Invalid redirect URI: {uri}',
    'oauth.redirectUriHttpsRequired': 'Redirect URI must use HTTPS (localhost exempt): {uri}',
    'oauth.invalidScopes': 'Invalid scopes: {scopes}',
    'oauth.mcpDisabled': 'MCP is not enabled on this server',
    'oauth.unsupportedResponseType': 'Only response_type=code is supported',
    'oauth.pkceRequired': 'PKCE with code_challenge_method=S256 is required (OAuth 2.1)',
    'oauth.codeChallengeInvalid': 'code_challenge must be 43 base64url characters (S256)',
    'oauth.clientIdRequired': 'client_id is required',
    'oauth.unknownClientId': 'Unknown client_id',
    'oauth.redirectUriMismatch': 'redirect_uri does not match any registered URI',
    'oauth.invalidTarget': 'Requested resource must be the TREK MCP endpoint',
    'oauth.scopeNotPermitted': 'None of the requested scopes are permitted for this client',
    'oauth.invalidClient': 'invalid_client',
    'oauth.invalidGrant': 'invalid_grant',
    'oauth.invalidRequest': 'invalid_request',
    'oauth.invalidToken': 'invalid_token',
    'oauth.unauthorizedClient': 'unauthorized_client',
    'oauth.unsupportedGrantType': 'unsupported_grant_type',
    'oauth.invalidRedirectUriCode': 'invalid_redirect_uri',
    'oauth.invalidScopeCode': 'invalid_scope',
    'oauth.invalidTargetCode': 'invalid_target',
    'oauth.mcpDisabledCode': 'mcp_disabled',
    'oauth.unsupportedResponseTypeCode': 'unsupported_response_type',
    'oauth.tooManyRequestsCode': 'too_many_requests',
    'oauth.serverErrorCode': 'server_error',
    'oauth.codeRedirectVerifierRequired': 'code, redirect_uri, and code_verifier are required',
    'oauth.refreshTokenRequired': 'refresh_token is required',
    'oauth.unsupportedGrantTypeMessage': 'Unsupported grant_type',
    'oauth.jwksFetchFailed': 'jwks_fetch_failed',
    'oauth.keyImportFailed': 'key_import_failed',
    'oauth.noJwksUri': 'no_jwks_uri',
    'oauth.malformedToken': 'malformed_token',
    'oauth.unsupportedAlg': 'unsupported_alg',
    'oauth.badHeader': 'bad_header',
    'oauth.signatureMismatch': 'signature_or_claim_mismatch',
    'oauth.jwtIssuerInvalid': 'signature_or_claim_mismatch: jwt issuer invalid. expected: {issuer}',
    'oauth.signatureMismatchDetail': 'signature_or_claim_mismatch: {detail}',
    'oauth.notOwner': 'not_owner',
    'oauth.closed': 'closed',
    'oauth.conflict': 'conflict',
    'oauth.replyNotFound': 'reply_not_found',
    'oauth.invalidIndex': 'invalid_index',
    'oauth.noForecast': 'no_forecast',
  },
  settings: {
    'settings.localLlmServerError': 'Local LLM server error ({status})',
    'settings.localLlmUnreachable': 'Could not reach local LLM server at {root}',
    'settings.pullFailed': 'Pull failed ({status})',
  },
  admin: {
    'admin.unknownCallbackAction': 'Unknown action: {action}',
  },
  places: {
    'places.importListFailed': 'Failed to import {label} Maps list. Make sure the list is shared publicly.',
  },
  files: {
    'files.unsupportedFileType': 'Unsupported file type: {filename}. Accepted: EML, PDF, PKPass, HTML, TXT',
  },
  backup: {
    'backup.integrityCheckFailed': 'Uploaded database failed integrity check: {result}',
    'backup.missingRequiredTable': 'Uploaded database is missing required table: {table}. This does not appear to be a TREK backup.',
  },
  transport: {
    'transport.airportCodeUnresolved': 'Could not resolve airport code "{code}". Use search_airports to find a valid IATA code, or supply lat/lng directly.',
    'transport.endpointMissingCoordinates': 'Endpoint "{name}" is missing coordinates. For flights set "code" to the IATA airport code; for other transport types supply lat/lng.',
  },
  auth: {
    'auth.cookieSessionRequired': 'Cookie session required for this endpoint',
    'auth.qrCodeGenerationFailed': 'Could not generate QR code',
    'auth.passkeyLoginNotConfigured': 'Passkey login is not configured for this server.',
    'auth.passkeyNotFound': 'Passkey not found',
    'auth.passkeyRegistrationFailed': 'Could not register this passkey.',
    'auth.passkeyAlreadyRegistered': 'This passkey is already registered.',
    'auth.invalidRegistrationResponse': 'Invalid registration response',
    'auth.registrationChallengeExpired': 'Registration challenge expired. Please try again.',
    'auth.mfaRequiredForAll': 'Two-factor authentication is required. Complete setup in Settings.',
    'auth.secureOwnAccountBeforeMfaRequired': 'Secure your own account with two-factor authentication or a passkey before requiring it for all users.',
    'auth.sessionNotFound': 'Session not found',
    'auth.codeRequired': 'Code required',
    'auth.codeExpired': 'Code expired',
    'auth.authenticationFailed': 'Authentication failed',
    'auth.registrationDisabled': 'Registration is disabled',
    'auth.emailNotVerified': 'Email not verified',
  },
  places_nameRequiredServer: {},
};

function listLocales() {
  return readdirSync(i18nRoot)
    .filter((n) => statSync(join(i18nRoot, n)).isDirectory() && n !== 'externalNotifications');
}

function escapeForTs(s) {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function addKeysToDomainFile(domain, entries) {
  const enPath = join(i18nRoot, 'en', `${domain}.ts`);
  if (!existsSync(enPath)) {
    console.warn(`Creating new domain file: ${domain}.ts`);
    writeFileSync(
      enPath,
      `import type { TranslationStrings } from '../types';\n\nconst ${domain}: TranslationStrings = {\n};\nexport default ${domain};\n`,
    );
  }
  let content = readFileSync(enPath, 'utf8');
  const existing = new Set();
  for (const m of content.matchAll(/^\s*'([^']+)'\s*:/gm)) existing.add(m[1]);

  const toAdd = [];
  for (const [key, value] of Object.entries(entries)) {
    if (!existing.has(key)) toAdd.push(`  '${key}': '${escapeForTs(value)}',`);
  }
  if (toAdd.length === 0) return 0;

  content = content.replace(/\n};\nexport default/, `\n${toAdd.join('\n')}\n};\nexport default`);
  writeFileSync(enPath, content);
  return toAdd.length;
}

function propagateDomainToLocales(domain) {
  const enContent = readFileSync(join(i18nRoot, 'en', `${domain}.ts`), 'utf8');
  const enKeys = new Map();
  for (const m of enContent.matchAll(/^\s*'([^']+)'\s*:\s*'((?:\\'|[^'])*)'/gm)) {
    enKeys.set(m[1], m[2].replace(/\\'/g, "'"));
  }

  for (const locale of listLocales()) {
    if (locale === 'en') continue;
    const locPath = join(i18nRoot, locale, `${domain}.ts`);
    if (!existsSync(locPath)) {
      writeFileSync(locPath, enContent.replace("'../types'", "'../types'"));
      continue;
    }
    let content = readFileSync(locPath, 'utf8');
    const existing = new Set();
    for (const m of content.matchAll(/^\s*'([^']+)'\s*:/gm)) existing.add(m[1]);
    const toAdd = [];
    for (const [key, value] of enKeys) {
      if (!existing.has(key)) toAdd.push(`  '${key}': '${escapeForTs(value)}',`);
    }
    if (toAdd.length > 0) {
      content = content.replace(/\n};\nexport default/, `\n${toAdd.join('\n')}\n};\nexport default`);
      writeFileSync(locPath, content);
    }
  }
}

function updateIndexForNewDomain(domain) {
  const indexPath = join(i18nRoot, 'en', 'index.ts');
  let content = readFileSync(indexPath, 'utf8');
  const importLine = `import ${domain} from './${domain}';`;
  if (content.includes(importLine)) return;
  // add import after last import
  const lastImport = content.lastIndexOf('\nimport ');
  const insertAt = content.indexOf('\n', lastImport) + 1;
  content = content.slice(0, insertAt) + importLine + '\n' + content.slice(insertAt);
  // add spread before closing locale
  content = content.replace(/\nconst locale = \{/, `\nconst locale = {`);
  if (!content.includes(`...${domain},`)) {
    content = content.replace(/\n};\nexport default locale;/, `\n  ...${domain},\n};\nexport default locale;`);
  }
  writeFileSync(indexPath, content);

  for (const locale of listLocales()) {
    if (locale === 'en') continue;
    const lp = join(i18nRoot, locale, 'index.ts');
    if (!existsSync(lp)) continue;
    let lc = readFileSync(lp, 'utf8');
    if (!lc.includes(importLine)) {
      const li = lc.lastIndexOf('\nimport ');
      const ia = lc.indexOf('\n', li) + 1;
      lc = lc.slice(0, ia) + importLine + '\n' + lc.slice(ia);
    }
    if (!lc.includes(`...${domain},`)) {
      lc = lc.replace(/\n};\nexport default locale;/, `\n  ...${domain},\n};\nexport default locale;`);
    }
    writeFileSync(lp, lc);
  }
}

function walkDir(dir, files = []) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name);
    if (ent.isDirectory() && ent.name !== 'node_modules') walkDir(p, files);
    else if (ent.isFile() && /\.(ts|tsx)$/.test(ent.name) && !ent.name.endsWith('.test.ts')) files.push(p);
  }
  return files;
}

function replaceInServerFiles() {
  const files = walkDir(serverRoot);
  let total = 0;
  for (const file of files) {
    let content = readFileSync(file, 'utf8');
    const orig = content;

    // Static replacements - longest strings first to avoid partial matches
    const sorted = Object.entries(MAPPING).sort((a, b) => b[0].length - a[0].length);
    for (const [str, { key }] of sorted) {
      const escaped = str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(error:\\s*)['\`]${escaped}['\`]`, 'g');
      content = content.replace(re, `$1'${key}'`);
      // error_description too
      const re2 = new RegExp(`(error_description:\\s*)['\`]${escaped}['\`]`, 'g');
      content = content.replace(re2, `$1'${key}'`);
    }

    // Template replacements
    for (const { pattern, key } of TEMPLATE_MAPPING) {
      content = content.replace(
        new RegExp(`(error:\\s*)\`[^\`]*\``, 'g'),
        (match, prefix) => {
          pattern.lastIndex = 0;
          if (pattern.test(match.slice(prefix.length))) return `${prefix}'${key}'`;
          return match;
        },
      );
    }

    // Special: validate.ts template
    content = content.replace(
      /error: `\$\{field\} must be \$\{max\} characters or less`/g,
      "error: 'common.fieldMaxLength'",
    );

    if (content !== orig) {
      writeFileSync(file, content);
      total++;
    }
  }
  return total;
}

function buildDomainEntries() {
  const byDomain = {};
  for (const [str, { key, domain }] of Object.entries(MAPPING)) {
    if (!byDomain[domain]) byDomain[domain] = {};
    byDomain[domain][key] = str;
  }
  for (const [domain, keys] of Object.entries(EXTRA_KEYS)) {
    if (!byDomain[domain]) byDomain[domain] = {};
    Object.assign(byDomain[domain], keys);
  }
  return byDomain;
}

function main() {
  const byDomain = buildDomainEntries();
  let keysAdded = 0;
  for (const [domain, entries] of Object.entries(byDomain)) {
    keysAdded += addKeysToDomainFile(domain, entries);
    propagateDomainToLocales(domain);
  }

  const filesChanged = replaceInServerFiles();

  console.log(`Added ${keysAdded} new keys to en/ domain files`);
  console.log(`Updated ${filesChanged} server files`);

  // Report remaining hardcoded errors
  try {
    const remaining = execSync(
      "rg \"error:\\\\s*['\\\"\\`]\" server/src --glob '!**/README.md' -l",
      { cwd: repoRoot, encoding: 'utf8' },
    ).trim().split('\n').filter(Boolean);
    console.log(`Files still with hardcoded error strings: ${remaining.length}`);
    if (remaining.length > 0 && remaining.length <= 20) console.log(remaining.join('\n'));
  } catch {
    console.log('No remaining hardcoded errors found');
  }
}

main();
