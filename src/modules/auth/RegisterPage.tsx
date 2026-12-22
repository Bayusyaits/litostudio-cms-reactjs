import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { UserPlus, CheckCircle } from 'lucide-react'
import { BusyScope, Button, FormField, getErrorMessage } from '@litostudio/ui-cms'
import { authService } from '@/services/auth.service'
import { useCaptcha } from './useCaptcha'
import { GoogleAuthButton } from './GoogleAuthButton'
import { ConsentCheckbox } from './LegalConsent'
import { ActivationExpired, isActivationExpired } from './ActivationExpired'
import { rememberSignupPlan, signupPlan } from './signupPlan'

const registerSchema = z.object({
  full_name: z.string().min(2, 'Full name must be at least 2 characters'),
  email:     z.string().email('Enter a valid email'),
  password:  z
    .string()
    .min(12, 'Password must be at least 12 characters')
    .regex(/[A-Z]/, 'Include at least one uppercase letter')
    .regex(/[a-z]/, 'Include at least one lowercase letter')
    .regex(/[0-9]/, 'Include at least one number')
    .regex(/[^A-Za-z0-9]/, 'Include at least one special character'),
  confirm_password: z.string(),
  accept_terms: z.boolean().refine((v) => v === true, 'Please accept the Terms of Service and the Privacy Policy to continue'),
}).refine((d) => d.password === d.confirm_password, {
  message: 'Passwords do not match',
  path: ['confirm_password'],
})
type RegisterForm = z.infer<typeof registerSchema>

export default function RegisterPage() {
  const [error, setError] = useState<string | null>(null)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [success, setSuccess] = useState(false)
  const [expiredEmail, setExpiredEmail] = useState<string | null>(null)
  const navigate = useNavigate()
  const planParam = useSearchParams()[0].get('plan')
  useEffect(() => rememberSignupPlan(planParam), [planParam])

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({ resolver: zodResolver(registerSchema), defaultValues: { accept_terms: false } })
  const acceptedTerms = watch('accept_terms')

  const captcha = useCaptcha()

  const onSubmit = async (values: RegisterForm) => {
    setError(null)
    const token = captcha.take()
    if (token === null) return
    try {
      await authService.register({
        email:     values.email,
        password:  values.password,
        full_name: values.full_name,
        accept_terms: true,
        plan:      planParam ?? signupPlan() ?? undefined,
      }, token)
      setSuccess(true)
      setTimeout(() => navigate('/login?registered=true', { replace: true }), 2500)
    } catch (err) {
      if (isActivationExpired(err)) setExpiredEmail(values.email)
      else setError(getErrorMessage(err))
    } finally {
      captcha.reset()
    }
  }

  if (expiredEmail) return <ActivationExpired email={expiredEmail} />

  if (success) {
    return (
      <div className="space-y-4 text-center">
        <div className="flex justify-center">
          <CheckCircle className="w-12 h-12 text-[var(--lito-teal)]" />
        </div>
        <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
          Check your email
        </h2>
        <p className="font-body text-sm text-[var(--text-muted)]">
          We sent a verification link to your email address. Click it within 1 day to activate your account.
        </p>
        <Link to="/login" className="font-body text-sm text-[var(--lito-teal)] hover:underline block">
          Back to sign in
        </Link>
      </div>
    )
  }

  return (
    <BusyScope busy={isSubmitting || googleBusy} className="block space-y-5">
      <div>
        <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
          Create your account
        </h2>
        <p className="font-body text-sm text-[var(--text-muted)] mt-1">
          Join Lito Studio to manage your visual stories
        </p>
      </div>

      <GoogleAuthButton onBusyChange={setGoogleBusy} label="Sign up with Google" onError={setError} consent={{ accepted: acceptedTerms === true }} beforeRedirect={() => sessionStorage.removeItem('oauth_return_to')} />

      <div className="relative flex items-center gap-3">
        <div className="flex-1 h-px bg-[var(--lito-border)]" />
        <span className="font-body text-xs text-[var(--text-muted)]">or</span>
        <div className="flex-1 h-px bg-[var(--lito-border)]" />
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormField
          label="Full Name"
          type="text"
          autoComplete="name"
          placeholder="Your full name"
          required
          error={errors.full_name?.message}
          {...register('full_name')}
        />
        <FormField
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="you@litostudio.id"
          required
          error={errors.email?.message}
          {...register('email')}
        />
        <FormField
          label="Password"
          type="password"
          autoComplete="new-password"
          placeholder="Min. 12 characters"
          required
          hint="At least 12 characters with an uppercase letter, a lowercase letter, a number and a symbol"
          error={errors.password?.message}
          {...register('password')}
        />
        <FormField
          label="Confirm Password"
          type="password"
          autoComplete="new-password"
          placeholder="Repeat your password"
          required
          error={errors.confirm_password?.message}
          {...register('confirm_password')}
        />

        <ConsentCheckbox error={errors.accept_terms?.message} {...register('accept_terms')} />

        {error && (
          <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200" role="alert">
            <p className="font-body text-xs text-red-600">{error}</p>
          </div>
        )}

        {captcha.box}

        <Button skin="cms"
          type="submit"
          className="w-full"
          leftIcon={<UserPlus className="w-4 h-4" />}
          loading={isSubmitting}
        >
          Create account
        </Button>
      </form>

      <p className="font-body text-center text-xs text-[var(--text-muted)]">
        Already have an account?{' '}
        <Link to="/login" className="text-[var(--lito-teal)] hover:underline">
          Sign in
        </Link>
      </p>
    </BusyScope>
  )
}
