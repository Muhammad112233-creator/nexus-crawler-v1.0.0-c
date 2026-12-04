import { Badge } from '@/components/ui/badge'
import {
  RELEVANCE_LABELS,
  REVIEW_LABELS,
  VERIFICATION_LABELS,
  type Lead,
  type RelevanceLabel,
  type ReviewStatus,
  type VerificationStatus,
} from '@/leads/types'

const REVIEW_VARIANT: Record<ReviewStatus, 'accent' | 'default' | 'success' | 'destructive'> = {
  new: 'accent',
  reviewed: 'default',
  approved: 'success',
  rejected: 'destructive',
}

const VERIFICATION_VARIANT: Record<VerificationStatus, 'muted' | 'outline' | 'success'> = {
  unverified: 'outline',
  'format-checked': 'muted',
  'manually-verified': 'success',
}

const RELEVANCE_VARIANT: Record<RelevanceLabel, 'outline' | 'success' | 'default' | 'muted' | 'destructive'> = {
  unscored: 'outline',
  relevant: 'success',
  possible: 'default',
  irrelevant: 'muted',
  excluded: 'destructive',
}

export const ReviewBadge = ({ status }: { status: ReviewStatus }) => <Badge variant={REVIEW_VARIANT[status]}>{REVIEW_LABELS[status]}</Badge>

export const VerificationBadge = ({ status }: { status: VerificationStatus }) => (
  <Badge variant={VERIFICATION_VARIANT[status]}>{VERIFICATION_LABELS[status]}</Badge>
)

export function RelevanceBadge({ relevance }: { relevance: Lead['relevance'] }) {
  if (relevance.label === 'unscored') return null
  return (
    <Badge variant={RELEVANCE_VARIANT[relevance.label]}>
      {RELEVANCE_LABELS[relevance.label]}
      {relevance.score !== null && relevance.label !== 'excluded' ? ` ${relevance.score}` : ''}
    </Badge>
  )
}
