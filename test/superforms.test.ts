import { describe, it, expect } from 'vitest';
import * as v from 'valibot';
import { guardAdapter, validateForm, formErrorsToGuardError } from '../src/superforms.js';
import { emailSchema, signInCodeSchema } from '../src/schemas.js';

const signInFormSchema = v.object({ email: emailSchema, code: signInCodeSchema });

describe('guardAdapter', () => {
	it('produces a superforms adapter for a Valibot schema', () => {
		const adapter = guardAdapter(signInFormSchema);
		expect(adapter).toBeDefined();
		expect(typeof adapter.validate).toBe('function');
	});
});

describe('validateForm', () => {
	it('returns ok + the validated form for good data', async () => {
		const result = await validateForm(
			{ email: 'USER@example.com', code: '042069' },
			signInFormSchema
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.form.valid).toBe(true);
		expect(result.form.data.email).toBe('user@example.com');
		expect(result.form.data.code).toBe('042069');
	});

	it('returns the fleet GuardError alongside the form for bad data', async () => {
		const result = await validateForm({ email: 'nope', code: '12' }, signInFormSchema);
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.form.valid).toBe(false);
		expect(result.error.code).toBe('validation_failed');
		const byPath = Object.fromEntries(result.error.issues.map((i) => [i.path, i]));
		expect(byPath['email']?.messageKey).toBe('guard.email.invalid');
		expect(byPath['email']?.message).toBe('Enter a valid email address.');
		expect(byPath['code']?.messageKey).toBe('guard.sign_in_code.invalid');
	});

	it('accepts real FormData, the shape a SvelteKit action receives', async () => {
		const formData = new FormData();
		formData.set('email', 'a@b.co');
		formData.set('code', '123456');
		const result = await validateForm(formData, signInFormSchema);
		expect(result.ok).toBe(true);
	});
});

describe('formErrorsToGuardError', () => {
	it('flattens nested errors and _errors into dot paths', () => {
		const error = formErrorsToGuardError({
			address: { city: ['Required'] },
			_errors: ['Form is invalid']
		});
		expect(error.code).toBe('validation_failed');
		expect(error.issues).toEqual([
			{ path: 'address.city', message: 'Required', messageKey: 'guard.invalid' },
			{ path: '', message: 'Form is invalid', messageKey: 'guard.invalid' }
		]);
	});

	it('maps key-born messages back to key + sentence', () => {
		const error = formErrorsToGuardError({ email: ['guard.email.invalid'] });
		expect(error.issues).toEqual([
			{ path: 'email', message: 'Enter a valid email address.', messageKey: 'guard.email.invalid' }
		]);
	});
});
