import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Menu, Bell, ChevronDown, User, LogOut, Settings } from 'lucide-react';
import { Avatar } from '@/shared/ui/Avatar';
import { Dropdown, DropdownItem, DropdownDivider } from '@/shared/ui/Dropdown';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { disableDevicePush, useDevicePushSync, useUnreadCount } from '@/features/notifications';

// Import the actual ENIT logo
import enitLogo from '@/assets/img/ENIT.png';

interface TopbarProps {
  onMenuClick?: () => void;
  showMenuButton?: boolean;
}

export function Topbar({ onMenuClick, showMenuButton = true }: TopbarProps) {
  const { user, userName, userType, logout } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const notificationCount = useUnreadCount(userType);
  useDevicePushSync(userType);

  const handleLogout = async () => {
    // The next person on this browser must not get this account's notifications. Signing out
    // does not wait long for it.
    const forgetDevice = userType ? disableDevicePush(userType).catch(() => undefined) : undefined;
    await Promise.race([forgetDevice, new Promise((resolve) => setTimeout(resolve, 2000))]);
    await logout();
  };

  const handleNotifications = () => {
    const basePath = userType === 'admin' ? '/admin' : userType === 'company' ? '/company' : '/user';
    navigate(`${basePath}/notifications`);
  };

  const handleSettings = () => {
    const basePath = userType === 'admin' ? '/admin' : userType === 'company' ? '/company' : '/user';
    navigate(`${basePath}/settings`);
  };

  const handleProfile = () => {
    if (userType === 'admin') { navigate('/admin/settings'); return; }
    const basePath = userType === 'company' ? '/company' : '/user';
    navigate(`${basePath}/profile`);
  };

  const displayName = userName || user?.name || t('auth.' + (userType || 'student'));
  const roleLabel =
    user?.accountType === 'Alumni' ? t('pipeline.types.Alumni') : userType ? t(`auth.${userType}`) : '';

  const userMenuTrigger = (
    <button
      type="button"
      className="flex items-center gap-2.5 rounded-md px-2 py-1 hover:bg-canvas"
      aria-haspopup="menu"
    >
      <Avatar src={null} fallback={displayName} size="sm" />
      <span className="hidden md:block text-start leading-tight">
        <span className="block text-sm font-medium text-ink line-clamp-1">{displayName}</span>
        <span className="block text-xs text-muted-foreground">{roleLabel}</span>
      </span>
      <ChevronDown className="w-4 h-4 text-neutral-500 hidden md:block" aria-hidden="true" />
    </button>
  );

  return (
    <header className="fixed inset-x-0 top-0 z-50 h-[var(--topbar-height)] border-b border-line bg-surface">
      <div className="h-full px-3 sm:px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          {showMenuButton && (
            <button
              type="button"
              onClick={onMenuClick}
              className="lg:hidden p-2 rounded-md text-ink hover:bg-canvas"
              aria-label={t('visitor.nav.openMenu')}
              aria-controls="app-sidebar"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
          )}

          <Link to="/" className="flex items-center gap-2.5 px-1">
            <img src={enitLogo} alt="" className="w-8 h-8 object-contain" />
            <span className="hidden sm:block font-semibold text-ink">ENIT Connect</span>
          </Link>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleNotifications}
            className="relative p-2 rounded-md text-body hover:bg-canvas hover:text-ink"
            aria-label={
              notificationCount > 0
                ? `${t('nav.notifications')} (${notificationCount})`
                : t('nav.notifications')
            }
          >
            <Bell className="w-5 h-5" aria-hidden="true" />
            {notificationCount > 0 && (
              <span
                className="absolute top-1 end-1 min-w-4 h-4 px-1 bg-danger-600 text-white text-[10px] font-medium rounded-full flex items-center justify-center tabular-nums"
                aria-hidden="true"
              >
                {notificationCount > 9 ? '9+' : notificationCount}
              </span>
            )}
          </button>

          <Dropdown trigger={userMenuTrigger} align="right">
            <DropdownItem icon={<User className="w-4 h-4" />} onClick={handleProfile}>
              {t('nav.profile')}
            </DropdownItem>
            <DropdownItem icon={<Settings className="w-4 h-4" />} onClick={handleSettings}>
              {t('nav.settings')}
            </DropdownItem>
            <DropdownDivider />
            <DropdownItem icon={<LogOut className="w-4 h-4" />} onClick={handleLogout} danger>
              {t('auth.logout')}
            </DropdownItem>
          </Dropdown>
        </div>
      </div>
    </header>
  );
}
