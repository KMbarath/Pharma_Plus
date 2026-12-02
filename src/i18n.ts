export const supportedCustomerLocales = [
  { code: 'en', name: 'English' },
] as const

export type CustomerLocale = (typeof supportedCustomerLocales)[number]['code']

type CustomerMessageKey =
  | 'family.title'
  | 'family.description'
  | 'family.add'
  | 'family.edit'
  | 'family.remove'
  | 'family.revoke'
  | 'family.adultConsent'
  | 'family.guardianAuthorization'
  | 'settings.title'
  | 'settings.description'
  | 'settings.language'
  | 'settings.languageStatus'
  | 'settings.theme'
  | 'settings.textSize'
  | 'settings.orderNotifications'
  | 'enquiry.title'
  | 'enquiry.privateDescription'
  | 'enquiry.new'
  | 'enquiry.filterAll'
  | 'enquiry.filterOpen'
  | 'enquiry.filterAnswered'
  | 'enquiry.openConversation'
  | 'enquiry.view'
  | 'enquiry.emptyFilter'
  | 'enquiry.conversation'
  | 'enquiry.approvedPharmacy'
  | 'enquiry.pharmacyApprovalChanged'
  | 'enquiry.today'
  | 'enquiry.yesterday'
  | 'enquiry.noMessages'
  | 'enquiry.threadNotice'
  | 'enquiry.refresh'
  | 'enquiry.promptTitle'
  | 'enquiry.promptDescription'
  | 'enquiry.ask'
  | 'enquiry.start'
  | 'enquiry.selectPharmacy'
  | 'enquiry.selectApprovedPharmacy'
  | 'enquiry.subject'
  | 'enquiry.subjectPlaceholder'
  | 'enquiry.question'
  | 'enquiry.questionPlaceholder'
  | 'enquiry.questionRequired'
  | 'enquiry.attachImage'
  | 'enquiry.imageGuidance'
  | 'enquiry.checkingImageAvailability'
  | 'enquiry.imageUnavailableScanner'
  | 'enquiry.imageUnavailableEncryption'
  | 'enquiry.imageUnavailableStorage'
  | 'enquiry.imagePreview'
  | 'enquiry.sensitiveDataWarning'
  | 'enquiry.messageTooLong'
  | 'enquiry.camera'
  | 'enquiry.gallery'
  | 'enquiry.send'
  | 'enquiry.sendText'
  | 'enquiry.sending'
  | 'enquiry.history'
  | 'enquiry.selectThread'
  | 'enquiry.noHistory'
  | 'enquiry.reply'
  | 'enquiry.replyPlaceholder'
  | 'enquiry.threadReplyPlaceholder'
  | 'enquiry.sendReply'
  | 'enquiry.sendMessage'
  | 'enquiry.noPharmacies'
  | 'enquiry.disclaimer'
  | 'enquiry.open'
  | 'enquiry.answered'
  | 'enquiry.imageUnavailable'

const customerMessages: Record<CustomerLocale, Record<CustomerMessageKey, string>> = {
  en: {
    'family.title': 'Family profiles',
    'family.description': 'Optional profiles for people you are authorized to support. No prescriptions or medical records are shared.',
    'family.add': 'Add family profile',
    'family.edit': 'Edit',
    'family.remove': 'Remove profile',
    'family.revoke': 'Revoke authorization',
    'family.adultConsent': 'I confirm this adult has explicitly consented to this profile being managed from my account.',
    'family.guardianAuthorization': 'I confirm I am the legal guardian or otherwise authorized to manage this minor’s profile.',
    'settings.title': 'Customer preferences',
    'settings.description': 'Preferences are saved to your account. Medicine names and medical instructions are never translated.',
    'settings.language': 'Language',
    'settings.languageStatus': 'English is available now. Other languages will appear only after complete translation and verification.',
    'settings.theme': 'Theme',
    'settings.textSize': 'Text size',
    'settings.orderNotifications': 'Order update notifications',
    'enquiry.title': 'Medicine enquiries',
    'enquiry.privateDescription': 'Private conversations with approved pharmacies',
    'enquiry.new': 'New enquiry',
    'enquiry.filterAll': 'All',
    'enquiry.filterOpen': 'Awaiting reply',
    'enquiry.filterAnswered': 'Replied',
    'enquiry.openConversation': 'Open conversation',
    'enquiry.view': 'View enquiry',
    'enquiry.emptyFilter': 'No enquiries in this state.',
    'enquiry.conversation': 'Conversation',
    'enquiry.approvedPharmacy': 'Approved pharmacy',
    'enquiry.pharmacyApprovalChanged': 'Pharmacy approval status has changed.',
    'enquiry.today': 'Today',
    'enquiry.yesterday': 'Yesterday',
    'enquiry.noMessages': 'No messages are available in this enquiry yet.',
    'enquiry.threadNotice': 'Private enquiry · not prescription approval.',
    'enquiry.refresh': 'Refresh',
    'enquiry.promptTitle': 'Have a medicine question?',
    'enquiry.promptDescription': 'Send a photo and ask a pharmacy. View previous replies securely.',
    'enquiry.ask': 'Ask',
    'enquiry.start': 'New medicine enquiry',
    'enquiry.selectPharmacy': 'Select pharmacy',
    'enquiry.selectApprovedPharmacy': 'Select approved pharmacy',
    'enquiry.subject': 'Subject',
    'enquiry.subjectPlaceholder': 'What would you like to ask?',
    'enquiry.question': 'Your question',
    'enquiry.questionPlaceholder': 'Type a question for the pharmacy…',
    'enquiry.questionRequired': 'Enter a question for the pharmacy.',
    'enquiry.attachImage': 'Attach an image (optional)',
    'enquiry.imageGuidance': 'Optional image · JPEG, PNG, or WebP · up to 5 MB',
    'enquiry.checkingImageAvailability': 'Checking secure image availability…',
    'enquiry.imageUnavailableScanner': 'Temporarily unavailable while malware scanning is disabled.',
    'enquiry.imageUnavailableEncryption': 'Unavailable until encrypted image storage is configured.',
    'enquiry.imageUnavailableStorage': 'Unavailable until private image storage is configured.',
    'enquiry.imagePreview': 'Selected medicine image preview',
    'enquiry.sensitiveDataWarning': 'Do not include unnecessary sensitive information. An enquiry does not authorize prescription dispensing.',
    'enquiry.messageTooLong': 'Subject and question must fit within 2000 characters.',
    'enquiry.camera': 'Take photo',
    'enquiry.gallery': 'Choose image',
    'enquiry.send': 'Send enquiry',
    'enquiry.sendText': 'Send text enquiry',
    'enquiry.sending': 'Sending…',
    'enquiry.history': 'Previous enquiries',
    'enquiry.selectThread': 'Select an enquiry to view its replies.',
    'enquiry.noHistory': 'Your enquiries and pharmacy replies will appear here.',
    'enquiry.reply': 'Reply',
    'enquiry.replyPlaceholder': 'Write a reply…',
    'enquiry.threadReplyPlaceholder': 'Type your message…',
    'enquiry.sendReply': 'Send reply',
    'enquiry.sendMessage': 'Send',
    'enquiry.noPharmacies': 'No approved pharmacies are available right now.',
    'enquiry.disclaimer': 'An enquiry is not a prescription and does not authorize dispensing prescription-only medicines.',
    'enquiry.open': 'Awaiting pharmacy reply',
    'enquiry.answered': 'Pharmacy replied',
    'enquiry.imageUnavailable': 'Image unavailable',
  },
}

export function customerText(locale: CustomerLocale, key: CustomerMessageKey): string {
  return customerMessages[locale][key]
}
