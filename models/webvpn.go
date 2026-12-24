package models

import (
	"strings"
	"time"
)

const (
	WebvpnModeSubdomain     = "subdomain"
	WebvpnModePath          = "path"
	DefaultWebvpnPathPrefix = "/----/"

	TLSFingerprintOff        = "off"
	TLSFingerprintMirror     = "mirror"
	TLSFingerprintChrome     = "chrome"
	TLSFingerprintFirefox    = "firefox"
	TLSFingerprintSafari     = "safari"
	TLSFingerprintEdge       = "edge"
	TLSFingerprintIOS        = "ios"
	TLSFingerprintRandomized = "randomized"
)

// NormalizeTLSFingerprint validates and normalizes configured upstream TLS fingerprint modes.
// Empty input returns ("", true) to indicate inherit/default.
func NormalizeTLSFingerprint(raw string) (string, bool) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "":
		return "", true
	case "off", "none", "disabled", "golang", "default", "native":
		return TLSFingerprintOff, true
	case "mirror", "auto", "passthrough", "client":
		return TLSFingerprintMirror, true
	case "chrome":
		return TLSFingerprintChrome, true
	case "firefox":
		return TLSFingerprintFirefox, true
	case "safari":
		return TLSFingerprintSafari, true
	case "edge":
		return TLSFingerprintEdge, true
	case "ios":
		return TLSFingerprintIOS, true
	case "randomized", "random":
		return TLSFingerprintRandomized, true
	default:
		return "", false
	}
}

type WebvpnBase struct {
	Id          int64     `xorm:"pk autoincr 'id'" json:"id"`
	Name        string    `xorm:"varchar(255) notnull 'name'" json:"name"`                                 // 服务名称，如 "校园主网关"
	Hostname    string    `xorm:"varchar(255) notnull 'hostname'" json:"hostname"`                         // 泛域名，如 "*.webvpn.example.com"
	Port        string    `xorm:"varchar(10) default '443' 'port'" json:"port"`                            // 监听端口，默认 443
	TLS         bool      `xorm:"bool default true 'tls'" json:"tls"`                                      // 是否启用 TLS
	H2          bool      `xorm:"bool default true 'h2'" json:"h2"`                                        // 是否启用 HTTP/2
	Certificate string    `xorm:"varchar(255) 'certificate'" json:"certificate"`                           // 关联证书
	AuthId      int64     `xorm:"bigint default 0 'auth_id'" json:"auth_id"`                               // 绑定的认证中心 ID (关联 Auth 表)
	Rules       string    `xorm:"text 'rules'" json:"rules"`                                               // 挂载的规则流水线 JSON，如 [{"type":"rule","id":"ip_limit"},{"type":"auth","id":1}]
	Fallback       string    `xorm:"varchar(32) default '404' 'fallback'" json:"fallback"`                       // 未匹配兜底策略: "404" 或 "login"
	TLSFingerprint string    `xorm:"varchar(32) default 'mirror' 'tls_fingerprint'" json:"tls_fingerprint"`      // 上游 TLS 指纹策略: mirror(默认) | chrome | firefox | safari | edge | ios | randomized | off
	Status         int       `xorm:"tinyint default 1 'status'" json:"status"`                                   // 1: 启用, 0: 禁用
	Remark      string    `xorm:"varchar(255) 'remark'" json:"remark"`                                     // 备注
	CreatedAt   time.Time `xorm:"created" json:"created_at"`
	UpdatedAt   time.Time `xorm:"updated" json:"updated_at"`
}

func (WebvpnBase) TableName() string {
	return "webvpn_base"
}

func (w *WebvpnBase) BeforeInsert() {
	if w.CreatedAt.IsZero() {
		w.CreatedAt = time.Now()
	}
	if w.UpdatedAt.IsZero() {
		w.UpdatedAt = time.Now()
	}
}

func (w *WebvpnBase) BeforeUpdate() {
	w.UpdatedAt = time.Now()
}

type WebvpnSite struct {
	Id              int64     `xorm:"pk autoincr 'id'" json:"id"`
	Name            string    `xorm:"varchar(255) notnull 'name'" json:"name"`                                 // 资源应用名称，如 "中国知网"
	BaseId          int64     `xorm:"index 'base_id'" json:"base_id"`                                          // 关联的 WebVPN 服务 ID
	Mode            string    `xorm:"varchar(32) default 'subdomain' 'mode'" json:"mode"`                      // 代理模式: "subdomain" (子域名模式, 默认), "path" (目录模式)
	TargetURL       string    `xorm:"varchar(512) notnull 'target_url'" json:"target_url"`                     // 目标真实地址，如 https://www.cnki.net
	Prefix          string    `xorm:"varchar(128) notnull 'prefix'" json:"prefix"`                             // 子域名前缀或站点标识，如 s-cnki 或 path-s-www-baidu-com-443
	Hosts           string    `xorm:"text 'hosts'" json:"hosts"`                                               // 关联地址/代理域名列表 (每行一个域名)
	Replace         string    `xorm:"text 'replace'" json:"replace"`                                           // 扩展内容替换 JSON map, 如 {"知网": "XX"}
	AllowedGroupIds string    `xorm:"varchar(255) default '[]' 'allowed_group_ids'" json:"allowed_group_ids"` // 允许访问的用户组 ID 列表 JSON 数组
	IsProtected     int       `xorm:"tinyint default 1 'is_protected'" json:"is_protected"`                    // 1: 保护模式(需登录), 0: 公开模式(免登录)
	TunnelId        int64     `xorm:"bigint 'tunnel_id'" json:"tunnel_id"`
	TunnelToken     string    `xorm:"varchar(255) 'tunnel_token'" json:"tunnel_token"`
	TunnelType      string    `xorm:"varchar(32) 'tunnel_type'" json:"tunnel_type"`
	TLSFingerprint  string    `xorm:"varchar(32) default '' 'tls_fingerprint'" json:"tls_fingerprint"`           // 上游 TLS 指纹覆盖: ""(跟随基础域) | mirror | chrome | firefox | safari | edge | ios | randomized | off
	Status          int       `xorm:"tinyint default 1 'status'" json:"status"`                                  // 1: 启用, 0: 禁用
	Remark          string    `xorm:"varchar(255) 'remark'" json:"remark"`                                     // 备注
	CreatedAt       time.Time `xorm:"created" json:"created_at"`
	UpdatedAt       time.Time `xorm:"updated" json:"updated_at"`
}

func (WebvpnSite) TableName() string {
	return "webvpn_site"
}

func (w WebvpnSite) EffectiveMode() string {
	if w.Mode == WebvpnModePath {
		return WebvpnModePath
	}
	return WebvpnModeSubdomain
}

func (w *WebvpnSite) BeforeInsert() {
	if w.CreatedAt.IsZero() {
		w.CreatedAt = time.Now()
	}
	if w.UpdatedAt.IsZero() {
		w.UpdatedAt = time.Now()
	}
}

func (w *WebvpnSite) BeforeUpdate() {
	w.UpdatedAt = time.Now()
}
