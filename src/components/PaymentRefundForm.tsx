import { useState, type FormEvent } from 'react'
import { CircleDollarSign, LoaderCircle } from 'lucide-react'
import { useContent } from '../content-context'
import { dataString, errorMessage } from '../content-schema'
import { formatMoney, parseMoneyToMinor } from '../domain/money'

interface PaymentRefundFormProps {
  amount: string
  onAmountChange: (value: string) => void
  currency: string
  remainingRefundMinor: number
  busy: boolean
  disabled: boolean
  externalError: string
  onRefund: (amountMinor: number, reason: string) => Promise<boolean>
}

export function PaymentRefundForm({
  amount,
  onAmountChange,
  currency,
  remainingRefundMinor,
  busy,
  disabled,
  externalError,
  onRefund,
}: PaymentRefundFormProps) {
  const { model, t } = useContent()
  const currencySymbol = dataString(model, 'currency.symbol')
  const [refundReason, setRefundReason] = useState(dataString(model, 'defaultRefundReason'))
  const [refundError, setRefundError] = useState('')

  async function submitRefund(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || disabled) return
    const amountMinor = parseMoneyToMinor(amount, model.locale)
    if (!amountMinor || amountMinor > remainingRefundMinor) {
      setRefundError(
        t('details.refundInvalidAmount', {
          amount: formatMoney(remainingRefundMinor, currency, model.locale),
        }),
      )
      return
    }
    if (refundReason.trim().length < 4) {
      setRefundError(t('details.refundInvalidReason'))
      return
    }

    setRefundError('')
    try {
      if (await onRefund(amountMinor, refundReason.trim())) {
        onAmountChange('')
        setRefundReason(dataString(model, 'defaultRefundReason'))
      }
    } catch (cause) {
      setRefundError(errorMessage(model, t, cause))
    }
  }

  return (
    <form className="refund-form" onSubmit={(event) => void submitRefund(event)}>
      <h4>{t('details.refundTitle')}</h4>
      <label>
        <span>
          {t('details.refundAmount', {
            amount: formatMoney(remainingRefundMinor, currency, model.locale),
          })}
        </span>
        <span className="amount-input-wrap">
          <span aria-hidden="true">{currencySymbol}</span>
          <input
            disabled={busy || disabled}
            inputMode="decimal"
            onChange={(event) => onAmountChange(event.target.value)}
            placeholder={t('details.refundPlaceholder')}
            value={amount}
          />
        </span>
      </label>
      <label>
        <span>{t('details.refundReason')}</span>
        <input
          disabled={busy || disabled}
          maxLength={160}
          onChange={(event) => setRefundReason(event.target.value)}
          value={refundReason}
        />
      </label>
      {(refundError || externalError) && (
        <p className="form-error" role="alert">
          {refundError || externalError}
        </p>
      )}
      <button className="secondary-button refund-submit" disabled={busy || disabled} type="submit">
        {busy ? (
          <>
            <LoaderCircle className="spin" aria-hidden="true" size={16} /> {t('details.recording')}
          </>
        ) : (
          <>
            <CircleDollarSign aria-hidden="true" size={16} /> {t('details.recordRefund')}
          </>
        )}
      </button>
      <p className="sandbox-notice">{t('details.refundSafety')}</p>
    </form>
  )
}
