import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { Bell, Lock, Palette, Save, Shield, User } from 'lucide-react';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { cn } from '../utils/helpers';

type SettingsTab = 'profile' | 'account' | 'appearance' | 'notifications' | 'privacy' | 'security';

const tabs: { id: SettingsTab; label: string; icon: typeof User }[] = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'account', label: 'Account', icon: Shield },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'privacy', label: 'Privacy', icon: Lock },
  { id: 'security', label: 'Security', icon: Shield },
];

export function SettingsPage() {
  const { user, profile, saveProfile } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');

  const [fullName, setFullName] = useState(profile?.full_name ?? user.name);
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url ?? '');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [density, setDensity] = useState<'comfortable' | 'compact'>('comfortable');
  const [emailDigest, setEmailDigest] = useState(true);
  const [impactAlerts, setImpactAlerts] = useState(true);
  const [contradictionAlerts, setContradictionAlerts] = useState(true);
  const [localOnlyIndex, setLocalOnlyIndex] = useState(true);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);

  useEffect(() => {
    setFullName(profile?.full_name ?? user.name);
    setAvatarUrl(profile?.avatar_url ?? '');
  }, [profile?.full_name, profile?.avatar_url, user.name]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError(null);

    if (activeTab === 'profile') {
      if (fullName.trim().length < 2) {
        setSaveError('Full name must be at least 2 characters.');
        return;
      }
      if (avatarUrl.trim() && !/^https?:\/\//i.test(avatarUrl.trim())) {
        setSaveError('Avatar URL must start with http:// or https://.');
        return;
      }

      setSaving(true);
      const result = await saveProfile({
        full_name: fullName.trim(),
        avatar_url: avatarUrl.trim() || null,
      });
      setSaving(false);

      if (result.error) {
        setSaveError(result.error);
        toast({ title: 'Could not save profile', description: result.error, variant: 'error' });
        return;
      }

      toast({ title: 'Profile updated', variant: 'success' });
      return;
    }

    toast({
      title: 'Preferences saved locally',
      description: 'Database persistence for these preferences is planned for a later phase.',
      variant: 'info',
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <div className="border-b border-[#E4E7EC] pb-5">
        <p className="font-mono-tech text-[11px] uppercase tracking-[0.08em] text-[#8B95A5]">
          Workspace Preferences
        </p>
        <h2 className="font-editorial mt-1 text-3xl font-normal tracking-[-0.02em] text-[#111827]">
          Settings
        </h2>
        <p className="mt-1 text-sm text-[#5B6472]">
          Manage your EchoVault profile, notifications, privacy, and security settings.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="p-2.5 h-fit lg:col-span-3">
          <nav className="space-y-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setSaveError(null);
                  }}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition cursor-pointer',
                    activeTab === tab.id
                      ? 'bg-[#EEF2FF] text-[#4F46E5]'
                      : 'text-[#5B6472] hover:bg-[#F4F5F7] hover:text-[#111827]',
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </Card>

        <Card className="p-6 lg:col-span-9">
          <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
            {saveError && (
              <div className="rounded-md border border-[#DC2626]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
                {saveError}
              </div>
            )}

            {activeTab === 'profile' && (
              <>
                <div>
                  <h3 className="text-base font-semibold text-[#111827]">Profile</h3>
                  <p className="text-xs text-[#5B6472]">
                    Synced with your Supabase <code className="font-mono-tech">profiles</code> record.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="profile-name" className="mb-1.5 block text-xs font-medium text-[#111827]">
                      Full name
                    </label>
                    <input
                      id="profile-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="h-10 w-full rounded-md border border-[#D0D5DD] px-3 text-sm text-[#111827] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/15"
                    />
                  </div>
                  <div>
                    <label htmlFor="profile-email" className="mb-1.5 block text-xs font-medium text-[#111827]">
                      Email address
                    </label>
                    <input
                      id="profile-email"
                      type="email"
                      value={user.email}
                      disabled
                      className="h-10 w-full rounded-md border border-[#E4E7EC] bg-[#FAFAFA] px-3 text-sm text-[#8B95A5] cursor-not-allowed"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="profile-avatar" className="mb-1.5 block text-xs font-medium text-[#111827]">
                      Avatar URL (optional)
                    </label>
                    <input
                      id="profile-avatar"
                      type="url"
                      value={avatarUrl}
                      onChange={(e) => setAvatarUrl(e.target.value)}
                      placeholder="https://example.com/avatar.png"
                      className="h-10 w-full rounded-md border border-[#D0D5DD] px-3 text-sm text-[#111827] placeholder-[#8B95A5] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/15"
                    />
                  </div>
                </div>
              </>
            )}

            {activeTab === 'account' && (
              <>
                <div>
                  <h3 className="text-base font-semibold text-[#111827]">Account</h3>
                  <p className="text-xs text-[#5B6472]">Basic account preferences.</p>
                </div>
                <div className="max-w-md space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#111827]">Language</label>
                    <select className="h-10 w-full rounded-md border border-[#D0D5DD] bg-white px-3 text-sm text-[#111827] focus:border-[#4F46E5] focus:outline-none">
                      <option>English (US)</option>
                      <option>English (UK)</option>
                    </select>
                  </div>
                </div>
              </>
            )}

            {activeTab === 'appearance' && (
              <>
                <div>
                  <h3 className="text-base font-semibold text-[#111827]">Appearance</h3>
                  <p className="text-xs text-[#5B6472]">Display density for lists and tables.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 max-w-lg">
                  {(['comfortable', 'compact'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setDensity(mode)}
                      className={cn(
                        'rounded-md border p-4 text-left transition cursor-pointer',
                        density === mode
                          ? 'border-[#4F46E5] bg-[#EEF2FF]/60'
                          : 'border-[#E4E7EC] bg-white hover:border-[#D0D5DD]',
                      )}
                    >
                      <p className="text-sm font-semibold capitalize text-[#111827]">{mode}</p>
                      <p className="mt-1 text-xs text-[#5B6472]">
                        {mode === 'comfortable'
                          ? 'Balanced spacing for reading and reviewing.'
                          : 'Tighter spacing for scanning longer lists.'}
                      </p>
                    </button>
                  ))}
                </div>
              </>
            )}

            {activeTab === 'notifications' && (
              <>
                <div>
                  <h3 className="text-base font-semibold text-[#111827]">Notifications</h3>
                  <p className="text-xs text-[#5B6472]">Choose which update alerts you want to receive.</p>
                </div>
                <div className="divide-y divide-[#E4E7EC]">
                  {[
                    {
                      label: 'Weekly summary email',
                      desc: 'Summary of newly uploaded and indexed files.',
                      checked: emailDigest,
                      set: setEmailDigest,
                    },
                    {
                      label: 'Document indexing alerts',
                      desc: 'Notify when uploaded files finish text extraction and embedding.',
                      checked: impactAlerts,
                      set: setImpactAlerts,
                    },
                    {
                      label: 'Knowledge Graph updates',
                      desc: 'Notify when new entities and relationships are added to your graph.',
                      checked: contradictionAlerts,
                      set: setContradictionAlerts,
                    },
                  ].map((item) => (
                    <label key={item.label} className="flex items-center justify-between gap-4 py-3.5 cursor-pointer">
                      <div>
                        <p className="text-sm font-medium text-[#111827]">{item.label}</p>
                        <p className="text-xs text-[#5B6472]">{item.desc}</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={item.checked}
                        onChange={(e) => item.set(e.target.checked)}
                        className="h-4 w-4 rounded border-[#D0D5DD] text-[#4F46E5]"
                      />
                    </label>
                  ))}
                </div>
              </>
            )}

            {activeTab === 'privacy' && (
              <>
                <div>
                  <h3 className="text-base font-semibold text-[#111827]">Privacy</h3>
                  <p className="text-xs text-[#5B6472]">Control how documents are indexed.</p>
                </div>
                <label className="flex items-center justify-between gap-4 rounded-md border border-[#E4E7EC] bg-[#FAFAFA] p-4 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium text-[#111827]">Keep indexing within my account</p>
                    <p className="text-xs text-[#5B6472]">
                      Protected by Supabase Row Level Security per user ID.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={localOnlyIndex}
                    onChange={(e) => setLocalOnlyIndex(e.target.checked)}
                    className="h-4 w-4 rounded border-[#D0D5DD] text-[#4F46E5]"
                  />
                </label>
              </>
            )}

            {activeTab === 'security' && (
              <>
                <div>
                  <h3 className="text-base font-semibold text-[#111827]">Security</h3>
                  <p className="text-xs text-[#5B6472]">Account protection settings.</p>
                </div>
                <label className="flex items-center justify-between gap-4 rounded-md border border-[#E4E7EC] bg-[#FAFAFA] p-4 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium text-[#111827]">Two-factor authentication</p>
                    <p className="text-xs text-[#5B6472]">
                      Placeholder toggle — MFA enrollment is planned for a later phase.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={twoFactorEnabled}
                    onChange={(e) => setTwoFactorEnabled(e.target.checked)}
                    className="h-4 w-4 rounded border-[#D0D5DD] text-[#4F46E5]"
                  />
                </label>
              </>
            )}

            <div className="flex justify-end border-t border-[#E4E7EC] pt-4">
              <Button type="submit" disabled={saving}>
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </motion.div>
  );
}
