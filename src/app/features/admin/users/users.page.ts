import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { AuthUser } from '../../auth/auth.models';
import { AdminApiService, Role } from '../admin-api.service';

const ROLE_ORDER = [
  'SYSTEM_ADMIN',
  'PROJECT_MANAGER',
  'MECHANICAL_DESIGNER',
  'ELECTRICAL_DESIGNER',
  'PURCHASE',
  'SOURCING',
  'SUPPLIERS',
  'RECEIVING_STORE',
  'QUALITY',
  'MECHANICAL_ASSEMBLY',
  'ELECTRICAL_ASSEMBLY',
  'CONTROLS',
];

@Component({
  selector: 'app-users-page',
  imports: [FormsModule, RouterLink],
  template: `
    <main class="admin-page">
      <header class="page-header">
        <div class="page-title">
          <p>ADMINISTRATION</p>
          <h1>User management</h1>
          <span>Manage accounts, roles, and access in one place.</span>
        </div>
        <nav class="header-actions" aria-label="User management actions">
          <button type="button" class="create-user-button" (click)="openCreateForm()"
            [disabled]="busy() || formOpen()" [attr.aria-expanded]="formOpen()"
            aria-controls="create-user-form">Create User</button>
          <a class="back-button" routerLink="/">← Overview</a>
        </nav>
      </header>
      @if (message()) { <p class="feedback success" role="status">{{ message() }}</p> }
      @if (error()) { <p class="feedback error" role="alert">{{ error() }}</p> }
      @if (formOpen()) {
        <form id="create-user-form" class="panel form" (ngSubmit)="saveUser()" #form="ngForm">
          <div class="form-heading">
            <div>
              <h2>{{ editingId() === null ? 'Create account' : 'Update account' }}</h2>
              <p>Enter the account details and choose the roles this user needs.</p>
            </div>
            <span class="required-note">* Required fields</span>
          </div>
          <label>Full name<input name="fullName" [(ngModel)]="fullName" required maxlength="120" autofocus /></label>
          <label>Email<input name="email" type="email" [(ngModel)]="email" required email /></label>
          <label>Mobile number<input name="mobileNumber" type="tel" [(ngModel)]="mobileNumber"
            maxlength="25" placeholder="Mobile number (optional)" /></label>
          <label>{{ editingId() === null ? 'Initial password' : 'New password (optional)' }}
            <span class="password-input">
              <input name="password" [type]="passwordVisible() ? 'text' : 'password'" [(ngModel)]="password"
                [required]="editingId() === null" minlength="8" maxlength="72"
                autocomplete="new-password" />
              <button type="button" class="password-toggle" (click)="togglePasswordVisibility()"
                [attr.aria-label]="passwordVisible() ? 'Hide password' : 'View password'">
                @if (passwordVisible()) {
                  <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">
                    <path d="M3 3l18 18M10.58 10.59a2 2 0 002.83 2.83M9.88 5.07A10.9 10.9 0 0112 4.75c5.5 0 9.5 4.25 10.5 7.25a10.4 10.4 0 01-2.16 3.75M6.61 6.61A10.7 10.7 0 001.5 12c1 3 5 7.25 10.5 7.25a10.6 10.6 0 003.18-.48"/>
                  </svg>
                } @else {
                  <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">
                    <path d="M1.5 12c1-3 5-7.25 10.5-7.25S21.5 9 22.5 12c-1 3-5 7.25-10.5 7.25S2.5 15 1.5 12zM12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z"/>
                  </svg>
                }
              </button>
            </span>
            @if (editingId() === null) {
              <small class="password-hint">Use at least 8 characters.</small>
            }
          </label>
          <div class="role-field">
            <span class="field-label">Roles</span>
            <details class="role-picker">
              <summary>{{ roleSelectionLabel() }}</summary>
              <div class="role-options">
                @for (role of roles(); track role.id) {
                  <label class="role-option">
                    <input type="checkbox" [ngModel]="selectedRoleCodes.includes(role.code)"
                      (ngModelChange)="toggleRole(role.code, $event)" [ngModelOptions]="{standalone: true}" />
                    <span>{{ role.name }} <small>({{ role.code }})</small></span>
                  </label>
                } @empty {
                  <span class="no-roles">No roles available.</span>
                }
              </div>
            </details>
            @if (selectedRoleCodes.length) {
              <div class="selected-roles" aria-label="Selected roles">
                @for (roleCode of selectedRoleCodes; track roleCode) {
                  <span class="role-chip">{{ roleCode }}</span>
                }
              </div>
            }
          </div>
          <div class="actions form-actions">
            <button [disabled]="form.invalid || busy()">
              {{ busy() ? (editingId() === null ? 'Creating…' : 'Saving…') : (editingId() === null ? 'Create user' : 'Save changes') }}
            </button>
            <button type="button" class="secondary" [disabled]="busy()" (click)="reset()">Cancel</button>
          </div>
        </form>
      }
      <section class="panel accounts-panel">
        <div class="accounts-heading">
          <div><h2>Accounts</h2><p>Manage user access and account status.</p></div>
          <span class="account-count">{{ users().length }} {{ users().length === 1 ? 'account' : 'accounts' }}</span>
        </div>
        @if (users().length === 0) { <p>No users found.</p> }
        @for (user of users(); track user.id) {
          <article class="user-row">
            <div><strong>{{ user.fullName }}</strong><span>{{ user.email }}</span>
              <span>{{ user.mobileNumber || 'No mobile number' }}</span></div>
            <div><span>{{ user.roles.join(', ') || 'No roles' }}</span>
              <span class="status" [class.inactive]="!user.active">{{ user.active ? 'Active' : 'Inactive' }}</span></div>
            <div class="actions">
              <button type="button" class="secondary" [disabled]="busy()" (click)="edit(user)">Edit</button>
              <button type="button" [disabled]="busy()" (click)="toggleStatus(user)">
                {{ user.active ? 'Deactivate' : 'Activate' }}
              </button>
            </div>
          </article>
        }
      </section>
    </main>
  `,
  styles: [`
    .admin-page { max-width: 1040px; margin: 30px auto; padding: 0 24px 24px; color: #24324a; }
    .page-header { display: flex; align-items: center; justify-content: space-between; gap: 20px; margin-bottom: 20px; }
    .page-title > p { margin: 0 0 5px; color: #5267a9; font-size: 11px; font-weight: 700; letter-spacing: .1em; }
    h1 { margin: 0; color: #17263e; font-size: clamp(24px, 3vw, 32px); }
    .page-title > span { display: block; margin-top: 6px; color: #64728a; font-size: 13px; }
    h2 { margin: 0; font-size: 18px; }
    .header-actions { display: flex; align-items: center; gap: 10px; }
    .create-user-button, .back-button { display: inline-flex; min-height: 40px; align-items: center; justify-content: center; padding: 9px 14px; border: 1px solid #d6dce7; border-radius: 8px; font: inherit; font-size: 13px; font-weight: 600; text-decoration: none; transition: background-color 140ms ease, border-color 140ms ease, transform 140ms ease; }
    .create-user-button { border-color: #4057a5; color: white; background: #4057a5; }
    .create-user-button::before { content: '+'; margin-right: 7px; font-size: 18px; font-weight: 400; line-height: 1; }
    .create-user-button:hover:not(:disabled) { border-color: #334889; background: #334889; transform: translateY(-1px); }
    .back-button { color: #344158; background: white; }
    .back-button:hover { border-color: #aeb9ca; background: #f5f7fb; }
    .panel { margin: 14px 0; padding: 22px; border: 1px solid #e1e6ee; border-radius: 12px; background: white; box-shadow: 0 6px 24px #1b2b450b; }
    .form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 18px; }
    .form-heading, .role-field, .form-actions { grid-column: 1 / -1; }
    .form-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding-bottom: 14px; border-bottom: 1px solid #edf0f4; }
    .form-heading p, .accounts-heading p { margin: 5px 0 0; color: #64728a; font-size: 12px; }
    .required-note { color: #64728a; font-size: 11px; }
    label { display: grid; gap: 6px; min-width: 0; font-size: 13px; font-weight: 600; }
    input { box-sizing: border-box; width: 100%; min-width: 0; padding: 10px; border: 1px solid #cbd3e0; border-radius: 7px; color: #24324a; background: #fff; font: inherit; font-weight: 400; transition: border-color 140ms ease, box-shadow 140ms ease; }
    input:focus { border-color: #5572ed; outline: none; box-shadow: 0 0 0 3px #5572ed20; }
    .password-input { display: grid; grid-template-columns: 1fr 44px; border: 1px solid #cbd3e0; border-radius: 7px; background: #fff; transition: border-color 150ms ease, box-shadow 150ms ease; }
    .password-input:focus-within { border-color: #4057a5; box-shadow: 0 0 0 3px #4057a521; }
    .password-input input { border: 0; border-radius: 7px 0 0 7px; }
    .password-input input:focus { box-shadow: none; }
    .password-toggle { width: 44px; height: 100%; padding: 0 10px; border: 0; border-radius: 0 7px 7px 0; color: #4057a5; background: #f7f8fb; display: inline-grid; place-items: center; }
    .password-toggle svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    .password-hint { color: #64728a; font-size: 11px; font-weight: 400; }
    .role-field { display: grid; gap: 8px; }
    .field-label { font-size: 13px; font-weight: 600; }
    .role-picker { position: relative; width: fit-content; min-width: 190px; }
    .role-picker summary { padding: 9px 12px; border: 1px solid #cbd3e0; border-radius: 7px; cursor: pointer; list-style: none; }
    .role-picker summary::-webkit-details-marker { display: none; }
    .role-picker summary::after { content: '▾'; float: right; margin-left: 18px; color: #64728a; }
    .role-picker[open] summary { border-color: #4057a5; border-radius: 7px 7px 0 0; }
    .role-options { position: absolute; z-index: 1; top: 100%; left: 0; box-sizing: border-box; width: max(100%, 260px); max-height: 240px; overflow-y: auto; padding: 6px; border: 1px solid #cbd3e0; border-top: 0; border-radius: 0 0 7px 7px; background: white; box-shadow: 0 8px 18px #1b2b4518; }
    .role-option { display: flex; align-items: center; gap: 9px; padding: 8px; border-radius: 5px; cursor: pointer; font-weight: 400; }
    .role-option:hover { background: #f5f7fb; }
    .role-option input { margin: 0; accent-color: #4057a5; }
    .role-option small, .no-roles { color: #64728a; font-size: 12px; }
    .no-roles { display: block; padding: 8px; }
    .selected-roles { display: flex; flex-wrap: wrap; gap: 6px; }
    .role-chip { padding: 4px 8px; border-radius: 999px; color: #344158; background: #e9edf4; font-size: 12px; }
    button { padding: 10px 14px; border: 0; border-radius: 7px; color: white; background: #4057a5; font: inherit; cursor: pointer; }
    .secondary { color: #344158; background: #e9edf4; } .actions { display: flex; gap: 8px; }
    .form-actions { padding-top: 14px; border-top: 1px solid #edf0f4; }
    .form-actions button { min-width: 120px; }
    .form-actions .secondary { border: 1px solid #d6dce7; background: #fff; }
    button:disabled { opacity: .6; cursor: not-allowed; }
    .feedback { margin: 0 0 12px; padding: 11px 14px; border: 1px solid transparent; border-radius: 8px; font-size: 13px; }
    .feedback.success { border-color: #b7e0c8; color: #176b44; background: #eaf7f0; }
    .feedback.error { border-color: #f0c2c7; color: #a52d39; background: #fff0f1; }
    .accounts-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 8px; }
    .account-count { padding: 5px 9px; border-radius: 999px; color: #4057a5; background: #eef2ff; font-size: 11px; font-weight: 700; white-space: nowrap; }
    .user-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, .8fr) auto; align-items: center; gap: 16px; padding: 14px 10px; border-top: 1px solid #edf0f4; border-radius: 6px; transition: background-color 140ms ease; }
    .user-row:hover { background: #f8faff; }
    .user-row div { display: grid; gap: 5px; min-width: 0; } .user-row span { color: #64728a; font-size: 12px; overflow-wrap: anywhere; }
    .user-row strong { color: #24324a; font-size: 14px; }
    .user-row .actions { justify-content: flex-end; }
    .user-row .actions button { min-height: 34px; padding: 7px 11px; font-size: 12px; }
    .status { color: #197048 !important; } .status.inactive { color: #a52d39 !important; }
    @media (max-width: 760px) {
      .admin-page { margin-top: 20px; padding: 0 16px 20px; }
      .page-header { align-items: flex-start; flex-direction: column; }
      .header-actions { width: 100%; }
      .header-actions > * { flex: 1; }
      .form { grid-template-columns: 1fr; }
      .form-heading, .role-field, .form-actions { grid-column: auto; }
    }
    @media (max-width: 650px) {
      .user-row { grid-template-columns: 1fr; gap: 10px; }
      .user-row .actions { justify-content: flex-start; }
      .panel { padding: 16px; }
    }
  `],
})
export class UsersPage {
  private readonly api = inject(AdminApiService);
  protected readonly users = signal<AuthUser[]>([]);
  protected readonly roles = signal<Role[]>([]);
  protected readonly editingId = signal<number | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly busy = signal(false);
  protected readonly passwordVisible = signal(false);
  protected fullName = '';
  protected email = '';
  protected mobileNumber = '';
  protected password = '';
  protected selectedRoleCodes: string[] = [];

  constructor() {
    forkJoin({ users: this.api.listUsers(), roles: this.api.listRoles() }).subscribe({
      next: ({ users, roles }) => {
        this.users.set(users);
        this.roles.set(roles
          .filter((role) => ROLE_ORDER.includes(role.code.toUpperCase()))
          .sort((left, right) =>
            ROLE_ORDER.indexOf(left.code.toUpperCase()) - ROLE_ORDER.indexOf(right.code.toUpperCase())));
      },
      error: () => this.error.set('Unable to load administration data.'),
    });
  }

  protected saveUser(): void {
    const editingId = this.editingId();
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    const request = editingId === null
      ? this.api.createUser({
          fullName: this.fullName.trim(),
          email: this.email.trim(),
          password: this.password,
          mobileNumber: this.mobileNumber.trim(),
          roleCodes: this.selectedRoleCodes,
        })
      : this.api.updateUser(editingId, {
          email: this.email.trim(),
          fullName: this.fullName.trim(),
          mobileNumber: this.mobileNumber.trim(),
          ...(this.password ? { password: this.password } : {}),
          roleCodes: this.selectedRoleCodes,
        });
    request.subscribe({
      next: (user) => {
        this.users.update((users) => editingId === null
          ? [...users, user]
          : users.map((item) => item.id === user.id ? user : item));
        this.message.set(editingId === null ? 'User account created successfully.' : 'User account updated successfully.');
        this.reset();
        this.busy.set(false);
      },
      error: (error: unknown) => {
        this.error.set(this.describeError(
          error,
          editingId === null
            ? 'Unable to create the user. Check the email and selected roles.'
            : 'Unable to update the user account.',
        ));
        this.busy.set(false);
      },
    });
  }

  protected openCreateForm(): void {
    if (this.formOpen()) {
      return;
    }
    this.reset();
    this.error.set('');
    this.message.set('');
    this.formOpen.set(true);
  }

  protected edit(user: AuthUser): void {
    this.error.set('');
    this.message.set('');
    this.formOpen.set(true);
    this.editingId.set(user.id);
    this.fullName = user.fullName;
    this.email = user.email;
    this.mobileNumber = user.mobileNumber ?? '';
    this.password = '';
    this.selectedRoleCodes = [...user.roles];
  }

  protected reset(): void {
    this.formOpen.set(false);
    this.editingId.set(null);
    this.fullName = '';
    this.email = '';
    this.mobileNumber = '';
    this.password = '';
    this.passwordVisible.set(false);
    this.selectedRoleCodes = [];
  }

  protected toggleStatus(user: AuthUser): void {
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    this.api.updateUserStatus(user.id, !user.active).subscribe({
      next: (updated) => {
        this.users.update((users) => users.map((item) => item.id === updated.id ? updated : item));
        this.message.set(`User account ${updated.active ? 'activated' : 'deactivated'} successfully.`);
        this.busy.set(false);
      },
      error: (error: unknown) => {
        this.error.set(this.describeError(error, 'Unable to update account status.'));
        this.busy.set(false);
      },
    });
  }

  protected toggleRole(roleCode: string, selected: boolean): void {
    this.selectedRoleCodes = selected
      ? [...this.selectedRoleCodes, roleCode]
      : this.selectedRoleCodes.filter((code) => code !== roleCode);
  }

  protected togglePasswordVisibility(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  protected roleSelectionLabel(): string {
    return this.selectedRoleCodes.length
      ? `${this.selectedRoleCodes.length} role${this.selectedRoleCodes.length === 1 ? '' : 's'} selected`
      : 'Select roles';
  }

  private describeError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && error.status === 403) {
      return 'You do not have permission to manage user accounts.';
    }
    if (error instanceof HttpErrorResponse && error.error?.detail) {
      return String(error.error.detail);
    }
    return fallback;
  }
}
