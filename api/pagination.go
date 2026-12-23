package api

import (
	"strconv"
	"strings"

	"github.com/bugfan/ang-admin/models"
	"github.com/gin-gonic/gin"
	"github.com/go-xorm/xorm"
)

// PaginationParams holds parsed pagination query parameters.
type PaginationParams struct {
	Enabled  bool
	Page     int
	PageSize int
}

// ParsePagination inspects query parameters for pagination (`page` / `currentPage`, `pageSize` / `page_size`).
// When neither parameter is provided, Enabled is false so non-paginated callers (e.g. form dropdowns)
// continue receiving the complete list in the legacy response format.
func ParsePagination(c *gin.Context) PaginationParams {
	pageStr := strings.TrimSpace(c.Query("page"))
	if pageStr == "" {
		pageStr = strings.TrimSpace(c.Query("currentPage"))
	}
	sizeStr := strings.TrimSpace(c.Query("pageSize"))
	if sizeStr == "" {
		sizeStr = strings.TrimSpace(c.Query("page_size"))
	}

	if pageStr == "" && sizeStr == "" {
		return PaginationParams{Enabled: false}
	}

	page, err := strconv.Atoi(pageStr)
	if err != nil || page < 1 {
		page = 1
	}

	pageSize, err := strconv.Atoi(sizeStr)
	if err != nil || pageSize < 1 {
		pageSize = 10
	}
	if pageSize > 500 {
		pageSize = 500
	}

	return PaginationParams{
		Enabled:  true,
		Page:     page,
		PageSize: pageSize,
	}
}

// Offset returns the SQL OFFSET for the current page.
func (p PaginationParams) Offset() int {
	return (p.Page - 1) * p.PageSize
}

// PaginatedResponse formats a unified paginated JSON payload.
func PaginatedResponse(list interface{}, total int64, p PaginationParams) gin.H {
	return gin.H{
		"code":    0,
		"message": "success",
		"data": gin.H{
			"list":        list,
			"total":       total,
			"pageSize":    p.PageSize,
			"currentPage": p.Page,
		},
	}
}

// QueryPaginated executes either a full Desc("id") query (when pagination params are absent)
// or a COUNT + LIMIT/OFFSET query (when pagination params are present), clamping out-of-range pages.
func QueryPaginated(
	c *gin.Context,
	modelBean interface{},
	listPtr interface{},
	applyFilters func(*xorm.Session),
) (PaginationParams, int64, error) {
	p := ParsePagination(c)
	engine := models.GetEngine()

	if !p.Enabled {
		session := engine.NewSession()
		defer session.Close()
		if applyFilters != nil {
			applyFilters(session)
		}
		err := session.Desc("id").Find(listPtr)
		return p, 0, err
	}

	countSession := engine.NewSession()
	defer countSession.Close()
	if applyFilters != nil {
		applyFilters(countSession)
	}
	total, err := countSession.Count(modelBean)
	if err != nil {
		return p, 0, err
	}

	if total == 0 {
		p.Page = 1
		return p, 0, nil
	}

	maxPage := int((total + int64(p.PageSize) - 1) / int64(p.PageSize))
	if p.Page > maxPage {
		p.Page = maxPage
	}

	dataSession := engine.NewSession()
	defer dataSession.Close()
	if applyFilters != nil {
		applyFilters(dataSession)
	}
	err = dataSession.Desc("id").Limit(p.PageSize, p.Offset()).Find(listPtr)
	return p, total, err
}
