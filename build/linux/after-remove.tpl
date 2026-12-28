#!/bin/bash

# Delete the link to the binary
# update-alternatives --remove <name> <path>: 'path' must be the registered alternative binary,
# not the generic symlink — see https://man7.org/linux/man-pages/man1/update-alternatives.1.html
if type update-alternatives >/dev/null 2>&1; then
    update-alternatives --remove '${executable}' '/opt/${sanitizedProductName}/${executable}'
else
    rm -f '/usr/bin/${executable}'
fi

APPARMOR_PROFILE_DEST='/etc/apparmor.d/${executable}'

# Remove and unload apparmor profile.
if [ -f "$APPARMOR_PROFILE_DEST" ]; then
  # Unload the profile from the running kernel before deleting the file so the
  # policy is not left enforced until the next reboot.  Mirror the chroot guard
  # used in the after-install script — live AppArmor operations are not
  # meaningful inside a chroot.
  # https://wiki.debian.org/AppArmor/HowToUse
  if apparmor_status --enabled > /dev/null 2>&1; then
    if ! { [ -x '/usr/bin/ischroot' ] && /usr/bin/ischroot; } && hash apparmor_parser 2>/dev/null; then
      apparmor_parser --remove "$APPARMOR_PROFILE_DEST" || true
    fi
  fi
  rm -f "$APPARMOR_PROFILE_DEST"
fi

# Best-effort single uninstall ping for OX Music Analytics (real remove/purge only, never upgrades).
if [ "$1" = "remove" ] || [ "$1" = "purge" ]; then
  url_re='^https://[A-Za-z0-9.-]+(:[0-9]+)?(/[A-Za-z0-9._~:/?#\[\]@!$&'\''()*+,;=-]*)?$'
  uuid_re='^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
  token_re='^[A-Za-z0-9_-]{32,256}$'

  collect_homes=""
  if command -v getent >/dev/null 2>&1; then
    collect_homes="$(getent passwd | awk -F: '$6 != "" { print $6 }' 2>/dev/null || true)"
  else
    for d in /home/* /root; do
      if [ -d "$d" ]; then
        collect_homes="${collect_homes}
$d"
      fi
    done
  fi

  seen_homes=""
  while IFS= read -r user_home; do
    [ -n "$user_home" ] || continue
    case "$seen_homes" in
      *"|$user_home|"*) continue ;;
    esac
    seen_homes="${seen_homes}|$user_home|"

    marker_dir="$user_home/.config/ox-music"
    marker="$marker_dir/ox-uninstall.txt"
    if [ -L "$user_home/.config" ] || [ -L "$marker_dir" ] || [ ! -d "$marker_dir" ] || [ -L "$marker" ] || [ ! -f "$marker" ]; then
      continue
    fi

    {
      IFS= read -r url || url=""
      IFS= read -r install_id || install_id=""
      IFS= read -r token || token=""
    } < "$marker" || true

    url="${url%$'\r'}"
    install_id="${install_id%$'\r'}"
    token="${token%$'\r'}"
    rm -f "$marker" || true

    if [[ "$url" =~ $url_re ]] && [[ "$url" != *'"'* ]] && [[ "$url" != *'&'* ]] && \
       [[ "$install_id" =~ $uuid_re ]] && [[ "$token" =~ $token_re ]]; then
      if command -v curl >/dev/null 2>&1; then
        curl --max-time 3 --silent --fail \
          -X POST \
          -H "x-install-id: $install_id" \
          -H "Authorization: Bearer $token" \
          -H "content-type: application/json" \
          -d "{}" \
          -- "$url/v1/uninstall" >/dev/null 2>&1 || true
      fi
    fi
  done <<< "$collect_homes"
fi
