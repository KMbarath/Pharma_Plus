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
  | 'settings.medicineNotifications'
  | 'enquiry.title'
  | 'enquiry.promptTitle'
  | 'enquiry.promptDescription'
  | 'enquiry.ask'
  | 'enquiry.start'
  | 'enquiry.selectPharmacy'
  | 'enquiry.question'
  | 'enquiry.questionPlaceholder'
  | 'enquiry.attachImage'
  | 'enquiry.imageGuidance'
  | 'enquiry.camera'
  | 'enquiry.gallery'
  | 'enquiry.send'
  | 'enquiry.sending'
  | 'enquiry.history'
  | 'enquiry.selectThread'
  | 'enquiry.noHistory'
  | 'enquiry.reply'
  | 'enquiry.replyPlaceholder'
  | 'enquiry.sendReply'
  | 'enquiry.noPharmacies'
  | 'enquiry.disclaimer'
  | 'enquiry.open'
  | 'enquiry.answered'
  | 'enquiry.imageUnavailable'

const customerMessages: Record<CustomerLocale, Record<CustomerMessageKey, string>> = {
  en: {
    'family.title': 'Family profiles',
    'family.description': 'Optional profiles for people you are authorized to support. No prescriptions or medical records are shared.',
    'family.add': 'Add family member',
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
    'settings.medicineNotifications': 'Opt-in medicine alert notifications',
    'enquiry.title': 'Medicine enquiries',
    'enquiry.promptTitle': 'Have a medicine question?',
    'enquiry.promptDescription': 'Send a photo and ask a pharmacy. View previous replies securely.',
    'enquiry.ask': 'Ask',
    'enquiry.start': 'Start an enquiry',
    'enquiry.selectPharmacy': 'Select pharmacy',
    'enquiry.question': 'Your question',
    'enquiry.questionPlaceholder': 'Describe what you would like to ask about this medicine.',
    'enquiry.attachImage': 'Attach a medicine image',
    'enquiry.imageGuidance': 'Optional image · JPEG, PNG, or WebP · up to 5 MB',
    'enquiry.camera': 'Take photo',
    'enquiry.gallery': 'Choose image',
    'enquiry.send': 'Send enquiry',
    'enquiry.sending': 'Sending…',
    'enquiry.history': 'Previous enquiries',
    'enquiry.selectThread': 'Select an enquiry to view its replies.',
    'enquiry.noHistory': 'Your enquiries and pharmacy replies will appear here.',
    'enquiry.reply': 'Reply',
    'enquiry.replyPlaceholder': 'Write a reply…',
    'enquiry.sendReply': 'Send reply',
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
